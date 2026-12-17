"""Local petition register. Each submitted report keeps its own row."""
import json
import re
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from model import analyse, read_csv, urgency

DB = Path(__file__).with_name("civirevia.sqlite3")
IST = timezone(timedelta(hours=5, minutes=30))


def connect(path=DB):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


def setup(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS cases (
            case_id TEXT PRIMARY KEY, department TEXT, opened TEXT, closed TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS petitions (
            id INTEGER PRIMARY KEY, token TEXT UNIQUE, text TEXT, ward TEXT, landmark TEXT,
            asset TEXT, reported TEXT, department TEXT, priority TEXT, status TEXT,
            outcome TEXT, candidate TEXT REFERENCES cases, answer TEXT, analysis TEXT,
            case_id TEXT REFERENCES cases
        );
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY, petition INTEGER REFERENCES petitions,
            time TEXT, action TEXT, note TEXT, answer TEXT, department TEXT, outcome TEXT
        );
    """)
    if not db.execute("SELECT 1 FROM cases").fetchone():
        for row in read_csv("cases.csv"):
            db.execute("INSERT INTO cases VALUES(:case_id,:department,:reported,:closed)", row)
            level, _ = urgency(row["text"])
            db.execute("""INSERT INTO petitions(text,ward,landmark,asset,reported,department,
                        priority,status,case_id) VALUES (:text,:ward,:landmark,:asset,:reported,
                        :department,:level,'History',:case_id)""", dict(row, level=level))
        db.commit()


def history(db):
    sql = """SELECT p.text,p.ward,p.landmark,p.asset,p.reported,c.department,c.case_id,c.closed
             FROM petitions p JOIN cases c ON p.case_id=c.case_id ORDER BY p.reported"""
    return [dict(row) for row in db.execute(sql)]


def register(db):
    rows = db.execute("""SELECT p.id,p.text,p.ward,p.landmark,p.asset,p.reported,p.department,
        p.priority,p.status,p.outcome,p.candidate,p.case_id,c.closed FROM petitions p
        LEFT JOIN cases c ON p.case_id=c.case_id ORDER BY p.reported DESC,p.id DESC""")
    return [dict(row) for row in rows]


def get_report(db, number):
    if type(number) is not int or not 0 < number < 2**31:
        raise ValueError("Invalid petition number.")
    row = db.execute("SELECT * FROM petitions WHERE id=?", (number,)).fetchone()
    if not row:
        raise ValueError("Petition not found.")
    result = dict(row)
    result.pop("token")
    result["reviews"] = [dict(x) for x in db.execute(
        "SELECT * FROM reviews WHERE petition=? ORDER BY id", (number,))]
    result["analysis"] = json.loads(result["analysis"]) if result["analysis"] else None
    return result


def checked(value, limit):
    if not isinstance(value,str) or len(value)>limit or "\x00" in value:
        raise ValueError(f"Use text up to {limit} characters.")
    if re.search(r"[\w.+-]+@[\w.-]+\.\w+|(?:\d[ ()-]*){10,}", value):
        raise ValueError("Use fictional examples without personal contact details.")
    return value.strip()


def timestamp(text):
    if not isinstance(text, str) or not re.fullmatch(r"20\d\d-\d\d-\d\dT\d\d:\d\d", text):
        raise ValueError("Enter a valid date and time in IST.")
    return datetime.fromisoformat(text).isoformat(timespec="minutes")


def validate(values):
    if not isinstance(values,dict):
        raise ValueError("Enter the petition details.")
    q = {key:checked(values.get(key,""), limit) for key,limit in
         [("text",2000),("ward",6),("landmark",75),("asset",32)]}
    if not any(ch.isalpha() for ch in q["text"]):
        raise ValueError("Describe the complaint in words.")
    if q["ward"]:
        if not re.fullmatch(r"[Ww]?0?[1-9]|[Ww]?[1-9]\d", q["ward"]):
            raise ValueError("Use a ward from W01 to W99, or leave it blank.")
        q["ward"] = f"W{int(q['ward'].upper().lstrip('W')):02}"
    if q["asset"] and not re.fullmatch(r"[A-Za-z0-9_-]{2,32}",q["asset"]):
        raise ValueError("Check the asset ID.")
    q["asset"] = q["asset"].upper()
    q["reported"] = timestamp(values.get("reported"))
    return q


def review(db, model, form):
    """Recalculate before saving. A pending decision can be completed later."""
    db.execute("BEGIN IMMEDIATE")
    token = form.get("token")
    if not isinstance(token,str) or not re.fullmatch(r"[a-zA-Z0-9-]{8,64}",token):
        raise ValueError("Refresh the form and try again.")
    existing = db.execute("SELECT id FROM petitions WHERE token=?", (token,)).fetchone()
    if existing:
        return {"id":existing["id"]}
    number = form.get("id")
    if number is not None:
        saved = get_report(db,number)
        if saved["status"] != "Pending":
            raise ValueError("This report was already reviewed.")
        q = validate(saved)
    else:
        q = validate(form.get("report"))
    answer = checked(form.get("answer",""),40)
    result = analyse(model,q,history(db),answer)
    candidate = result["matches"][0]["case"] if result["matches"] else None
    if candidate != form.get("candidate") or result["outcome"] != form.get("outcome"):
        raise ValueError("The evidence changed. Analyse again.")
    action = form.get("action")
    selected = form.get("department")
    note = checked(form.get("note",""),300)
    if action not in ["Approved","Rejected","Pending","Separate"] or selected not in model.words:
        raise ValueError("Select a valid action and department.")
    if action=="Approved" and not result["can_link"]:
        raise ValueError("Check the location or restoration details before approval.")
    if action=="Rejected" and not candidate:
        raise ValueError("There is no match to reject.")
    if not note and (action=="Rejected" or selected!=result["routes"][0][0]):
        raise ValueError("Explain the rejection or department change in the review note.")
    case_id = None
    if action=="Approved" and result["outcome"]=="Open repeat":
        if selected != result["matches"][0]["department"]:
            raise ValueError("Use the same department as the open case or save separately.")
        case_id = candidate
    elif action!="Pending":
        case_id = "C-" + uuid.uuid4().hex[:7].upper()
        db.execute("INSERT INTO cases(case_id,department,opened) VALUES(?,?,?)",
                   (case_id,selected,q["reported"]))
    if number is None:
        number = db.execute("""INSERT INTO petitions(token,text,ward,landmark,asset,reported)
                  VALUES(:token,:text,:ward,:landmark,:asset,:reported)""",dict(q,token=token)).lastrowid
    db.execute("""UPDATE petitions SET department=?, priority=?, status=?, outcome=?, candidate=?,
                  answer=?, analysis=?, case_id=? WHERE id=?""",
               (selected,result["priority"],action,result["outcome"],candidate,answer,
                json.dumps(result,ensure_ascii=False),case_id,number))
    db.execute("INSERT INTO reviews VALUES(NULL,?,?,?,?,?,?,?)",
               (number,datetime.now(IST).isoformat(timespec="seconds"),action,note,answer,selected,result["outcome"]))
    return {"id":number}
