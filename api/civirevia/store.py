"""Local event journal. Every projection is rebuilt from verified events."""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

from .config import DATA, DEPTS, IST, VERSION, now
from .decision import field, validate
from .review import assess
from .text import issue, urgency

NEXT = {
    "Disputed": ["Reopened", "Resolved"],
    "Confirmed": [],
    "Assigned": ["In progress"],
    "In progress": ["Resolved"],
    "Resolved": ["Reopened"],
    "Reopened": ["In progress"],
}
ZERO = "0" * 64


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


class Conflict(Exception):
    pass


class IntegrityError(Exception):
    pass


def reports_from(events):
    reports = {}
    for event in events:
        key = event["id"]
        if key not in reports:
            reports[key] = {**event["report"], "id": key, "timeline": [], "link": None}
        row = reports[key]
        for name in (
            "status",
            "department",
            "priority",
            "link",
            "relation",
            "analysis",
            "answer",
            "decision",
            "feedback",
        ):
            if name in event:
                row[name] = event[name]
        row["timeline"].append({k: event[k] for k in ("at", "role", "status", "note", "public")})
        row["rev"] = len(row["timeline"])
        row["timeline"][-1]["actor"] = event.get("actor", event["role"])
    return reports


def past_cases(reports):
    history = []
    for row in reports.values():
        if row["status"] == "Pending":
            continue
        timeline = row["timeline"]
        active = [e for e in timeline if e["status"] != "Pending"]
        events = [
            dict(
                event_at=e["at"],
                recorded_at=e["at"],
                event_type="CLOSED" if e["status"] in ("Resolved", "Confirmed") else "OPEN",
            )
            for e in active
        ]
        history.append(
            dict(
                case_id=row["id"],
                petition_id=row["id"],
                department=row["department"],
                text=row["text"],
                ward=row["ward"],
                landmark=row["landmark"],
                asset_id=row["asset_id"],
                reported_at=row["reported_at"],
                available_at=timeline[0]["at"],
                linked_at=active[0]["at"],
                events=events,
                issue=issue(row["text"]),
            )
        )
    return history


class Store:
    def __init__(self, directory, model):
        self.model = model
        directory = Path(directory)
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        key = directory / "journal.key"
        self.path = directory / "cases.sqlite3"
        if not key.exists():
            if self.path.exists():
                raise IntegrityError("Restore the original journal.key with this database.")
            with os.fdopen(os.open(key, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as out:
                out.write(secrets.token_bytes(32))
        self.key = key.read_bytes()
        if len(self.key) != 32:
            raise IntegrityError("Invalid journal key.")
        with closing(self.connect()) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS journal(
                    seq INTEGER PRIMARY KEY, request TEXT UNIQUE NOT NULL, payload TEXT NOT NULL,
                    signature TEXT NOT NULL);
                CREATE TRIGGER IF NOT EXISTS keep_events BEFORE UPDATE ON journal
                BEGIN SELECT RAISE(ABORT,'Append only'); END;
                CREATE TRIGGER IF NOT EXISTS keep_history BEFORE DELETE ON journal
                BEGIN SELECT RAISE(ABORT,'Append only'); END;
            """)
            db.execute("BEGIN IMMEDIATE")
            events, head = self.read(db)
            if not events:
                self.seed(db, head)

    def connect(self):
        return sqlite3.connect(self.path, timeout=5)

    def digest(self, value):
        return hmac.new(self.key, value.encode(), hashlib.sha256).hexdigest()

    def read(self, db):
        head, events = ZERO, []
        for i, request, payload, mac in db.execute("SELECT * FROM journal ORDER BY seq"):
            actual = self.digest(encode([head, i, request, payload]))
            if i != len(events) + 1 or not hmac.compare_digest(actual, mac):
                raise IntegrityError("Journal integrity check failed. No changes were made.")
            events.append(json.loads(payload))
            head = mac
        return events, head

    def append(self, db, head, request, event):
        i = db.execute("SELECT COALESCE(MAX(seq),0)+1 FROM journal").fetchone()[0]
        payload = encode(event)
        signature = self.digest(encode([head, i, request, payload]))
        db.execute("INSERT INTO journal VALUES (?,?,?,?)", (i, request, payload, signature))
        return signature

    def seed(self, db, head):
        fixture = json.loads((DATA / "demo_fixture.json").read_text(encoding="utf8"))
        offset = datetime.now(IST).replace(microsecond=0) - datetime(
            2026, 12, 18, 9, 40, tzinfo=IST
        )

        def clock(value):
            return (datetime.fromisoformat(value).replace(tzinfo=IST) + offset).isoformat()

        events = []
        for uid, dept, text, ward, landmark, asset, opened, closed in fixture:
            report = validate(
                dict(
                    text=text,
                    ward=ward,
                    landmark=landmark,
                    asset_id=asset,
                    reported_at=clock(opened),
                )
            )
            events.append(
                dict(
                    id=uid,
                    report=report,
                    at=clock(opened),
                    department=dept,
                    priority=urgency(text)[0],
                    status="Assigned",
                    role="Fixture",
                    public="Report assigned.",
                    note="Fictional example.",
                    relation="Initial report",
                )
            )
            if closed:
                events.append(
                    dict(
                        id=uid,
                        at=clock(closed),
                        status="Resolved",
                        role="Fixture",
                        public="Work marked complete.",
                        note="Fictional closure.",
                    )
                )
        for i, event in enumerate(sorted(events, key=lambda e: e["at"])):
            head = self.append(db, head, "seed-" + str(i), event)

        # Pending cases go through the same inference code as new submissions.
        reports = reports_from(sorted(events, key=lambda e: e["at"]))
        for uid, text, ward, place, mins in [
            (
                "CV-1001",
                "Water is seeping from a pipe near the entrance.",
                "W08",
                "Union Library",
                85,
            ),
            ("CV-1002", "குப்பை தொட்டி நிரம்பியுள்ளது.", "W03", "Jade Park", 50),
            (
                "CV-1003",
                "The street cable is sparking above the bus stop.",
                "W11",
                "Orchid Square",
                18,
            ),
            ("CV-1004", "There is a deep pothole near the school.", "W04", "Market Gate", 11),
        ]:
            at = (datetime.now(IST) - timedelta(minutes=mins)).isoformat()
            report = validate(dict(text=text, ward=ward, landmark=place, reported_at=at))
            a = assess(self.model, report, past_cases(reports))
            event = dict(
                id=uid,
                at=at,
                report=report,
                role="Fixture",
                status="Pending",
                public="Received for review.",
                note="",
                priority=a["urgency"],
                analysis=a,
                answer="",
                department=a["routes"][0]["name"],
                relation=a["title"],
            )
            head = self.append(db, head, "seed-" + uid, event)

    def snapshot(self):
        with closing(self.connect()) as db:
            events, head = self.read(db)
        return reports_from(events), dict(count=len(events), head=head)

    def insight(self, reports, body):
        if body.get("id"):
            row = reports.get(str(body["id"]))
            if not row or row["status"] != "Pending":
                raise Conflict("This petition is no longer pending. Refresh the register.")
            raw = row
        else:
            raw = body.get("report")
            if not isinstance(raw, dict):
                raise ValueError("Enter a complaint.")
            raw = dict(raw, reported_at=now())
        return assess(self.model, raw, past_cases(reports), body.get("answer", ""))

    def receipt(self, uid):
        return uid + "." + self.digest("receipt/" + uid)[:32]

    def receipt_id(self, code):
        if not isinstance(code, str) or len(code) > 80 or not code.isascii():
            raise ValueError("Invalid receipt.")
        uid = code.split(".")[0]
        if not hmac.compare_digest(self.receipt(uid), code):
            raise ValueError("Invalid receipt.")
        return uid

    def track(self, code):
        uid = self.receipt_id(code)
        reports, _ = self.snapshot()
        row = reports.get(uid)
        if not row:
            raise ValueError("Invalid receipt.")
        return dict(
            id=uid,
            status=row["status"],
            rev=row["rev"],
            department=row["department"],
            updates=[
                dict(at=e["at"], status=e["status"], message=e["public"]) for e in row["timeline"]
            ],
        )

    def write(self, role, action, body, actor=None):
        permitted = {
            "feedback": "Resident",
            "report": "Resident",
            "submit": "Officer",
            "decide": "Supervisor",
            "progress": "Supervisor",
        }
        if role != permitted.get(action) or action not in permitted:
            raise PermissionError("This action is not available to your role.")
        token = body.get("request")
        if not isinstance(token, str) or not (16 <= len(token) <= 80) or not token.isascii():
            raise ValueError("Missing request ID. Refresh and retry.")
        request = self.digest((actor or role) + "/" + token)
        body_hash = self.digest(encode([action, body]))
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            events, head = self.read(db)
            found = db.execute("SELECT seq FROM journal WHERE request=?", (request,)).fetchone()
            if found:
                event = events[found[0] - 1]
                if event["body_hash"] != body_hash:
                    raise Conflict("That request ID has already been used.")
            else:
                reports = reports_from(events)
                note = field(body.get("note", ""), 400, "internal note")
                if action in ("report", "feedback"):
                    note = ""
                if action in ("submit", "report"):
                    a = self.insight(reports, body)
                    if body.get("id") or a["report"]["text"] == "":
                        raise ValueError("Enter a new report.")
                    uid = "CV-" + secrets.token_hex(5).upper()
                    event = dict(
                        id=uid,
                        report=a["report"],
                        analysis=a,
                        priority=a["urgency"],
                        answer=a["answer"],
                        department=a["routes"][0]["name"],
                        status="Pending",
                        relation=a["title"],
                        public="Received for review.",
                    )
                else:
                    uid = (
                        self.receipt_id(body.get("receipt"))
                        if action == "feedback"
                        else str(body.get("id", ""))
                    )
                    row = reports.get(uid)
                    if not row or row["rev"] != body.get("rev"):
                        raise Conflict(
                            "Another review changed this report. Refresh before continuing."
                        )
                    if action == "feedback":
                        response = body.get("response")
                        if row["status"] != "Resolved" or response not in (
                            "Fixed",
                            "Never stopped",
                            "Returned",
                        ):
                            raise Conflict("This resolution is no longer awaiting feedback.")
                        message = {
                            "Fixed": "Resident confirmed the repair.",
                            "Never stopped": "Resident reported the issue never stopped. Review requested.",
                            "Returned": "Resident reported the issue returned. Review requested.",
                        }[response]
                        event = dict(
                            id=uid,
                            status="Confirmed" if response == "Fixed" else "Disputed",
                            public=message,
                            feedback=response,
                        )
                    elif action == "decide":
                        event = self.decision(reports, row, body, note)
                    else:
                        status = body.get("status")
                        if row["status"] == "Disputed" and not note:
                            raise ValueError(
                                "Document the follow-up before changing a disputed closure."
                            )
                        if status not in NEXT.get(row["status"], []):
                            raise ValueError("That transition is unavailable.")
                        message = field(body.get("message", ""), 200, "public update")
                        if not message:
                            raise ValueError("Enter a public progress update.")
                        event = dict(id=uid, status=status, public=message, feedback=None)
                event.update(
                    role=role,
                    actor=actor or role,
                    at=now(),
                    note=note,
                    body_hash=body_hash,
                    model=VERSION,
                )
                self.append(db, head, request, event)
            result = dict(id=event["id"], status=event["status"])
            if action in ("submit", "report"):
                result["receipt"] = self.receipt(event["id"])
            return result

    def decision(self, reports, row, body, note):
        a = self.insight(reports, body)
        if a["fingerprint"] != body.get("fingerprint"):
            raise Conflict("The evidence changed. Refresh the analysis.")
        choice = body.get("choice")
        dept = body.get("department")
        priority = body.get("priority") or a["urgency"]
        if priority not in ("NORMAL", "HIGH", "CRITICAL"):
            raise ValueError("Choose a valid priority.")
        if choice not in ("Link", "Separate", "Reject") or dept not in DEPTS:
            raise ValueError("Choose a department and a decision.")
        if choice == "Reject" and not a["best"]:
            raise ValueError("There is no candidate to reject.")
        if choice == "Link":
            if not a["can_approve"] or not a["best"]:
                raise ValueError("Resolve uncertainty or keep the report separate.")
            if a["relation"] == "OPEN_CASE_REPEAT" and dept != a["best"]["department"]:
                raise ValueError("Use the same service as the open case or save separately.")
        if (
            choice == "Reject"
            or dept != a["routes"][0]["name"]
            or priority != a["urgency"]
            or a["uncertain"]
            or a["urgency"] == "CRITICAL"
            or (choice == "Link" and a["fragile"])
        ) and not note:
            raise ValueError("Record why you made this decision in the internal note.")
        return dict(
            id=row["id"],
            status="Assigned",
            department=dept,
            priority=priority,
            analysis=a,
            answer=a["answer"],
            decision=choice,
            link=a["best"]["case_id"] if choice == "Link" else None,
            relation=a["title"] if choice == "Link" else "Separate report",
            public="Assigned to " + dept + ".",
        )
