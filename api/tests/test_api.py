"""End-to-end ASGI checks with isolated cookies and a disposable event journal."""

import os
import secrets
import tempfile
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient

from civirevia.api import create_app


def key():
    return secrets.token_hex(16)


def school():
    return dict(
        text="School gate pakkathula pipe leak aagudhu.",
        ward="W07",
        asset_id="PIPE-W07-014",
        landmark="Lotus School Gate A",
    )


class DeskAPI(IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        self.codes = {"Officer": key(), "Supervisor": key()}
        with patch.dict(
            os.environ, {"CIVI_" + k.upper() + "_CODE": v for k, v in self.codes.items()}
        ):
            self.app = create_app(home.name, gateway="test")
        self.public = self.client()
        self.officer, self.supervisor = self.client(), self.client()
        for role, session in zip(self.codes, [self.officer, self.supervisor]):
            response = await session.post("/login", json={"role": role, "code": self.codes[role]})
            self.assertEqual(response.status_code, 200)
            self.assertIn("HttpOnly", response.headers["set-cookie"])

    def client(self):
        client = AsyncClient(
            transport=ASGITransport(app=self.app),
            base_url="http://localhost/api/v1",
            headers={"x-civirevia-gateway": "test"},
        )
        self.addAsyncCleanup(client.aclose)
        return client

    async def test_role_boundaries(self):
        self.assertEqual((await self.public.get("/petitions")).status_code, 401)
        self.assertEqual(
            (
                await self.public.get("/health", headers={"x-civirevia-gateway": "wrong"})
            ).status_code,
            403,
        )
        p = {"request": key(), "report": school()}
        self.assertEqual((await self.supervisor.post("/petitions", json=p)).status_code, 403)
        self.assertEqual(
            (
                await self.public.post("/public/petitions", json={**p, "note": "invalid"})
            ).status_code,
            422,
        )
        await self.officer.post("/logout", json={})
        self.assertEqual((await self.officer.get("/petitions")).status_code, 401)

    async def test_resident_dispute(self):
        submit = dict(request=key(), report=school())
        saved = (await self.public.post("/public/petitions", json=submit)).json()
        self.assertEqual(saved, (await self.public.post("/public/petitions", json=submit)).json())
        route = "/petitions/" + saved["id"]
        answer = {"answer": "STOPPED_THEN_RETURNED"}
        analysis = (await self.supervisor.post(route + "/analysis", json=answer)).json()
        self.assertEqual(analysis["title"], "Possible recurrence")
        self.assertEqual(analysis["best"]["case_id"], "W-041")
        decision = dict(
            request=key(),
            rev=1,
            choice="Link",
            department="Water Supply",
            note="Internal only",
            fingerprint=analysis["fingerprint"],
            **answer,
        )
        self.assertEqual(
            (await self.officer.post(route + "/decision", json=decision)).status_code, 403
        )
        self.assertEqual(
            (await self.supervisor.post(route + "/decision", json=decision)).status_code, 200
        )
        for rev, status in [(2, "In progress"), (3, "Resolved")]:
            update = dict(
                request=key(), rev=rev, status=status, message="Service visit", note="Private"
            )
            self.assertEqual(
                (await self.supervisor.post(route + "/status", json=update)).status_code, 200
            )
        receipt = {"receipt": saved["receipt"]}
        status = (await self.public.post("/public/status", json=receipt)).json()
        self.assertEqual(status["status"], "Resolved")
        for text in ("Internal only", "Private", "W-041", school()["text"]):
            self.assertNotIn(text, str(status))
        vote = dict(request=key(), rev=4, response="Returned", **receipt)
        self.assertEqual(
            (await self.public.post("/public/feedback", json=vote)).json()["status"], "Disputed"
        )
        self.assertEqual(
            (
                await self.public.post("/public/feedback", json=dict(vote, request=key()))
            ).status_code,
            409,
        )
        update = dict(request=key(), rev=5, status="Reopened", message="Inspecting again")
        self.assertEqual(
            (await self.supervisor.post(route + "/status", json=update)).status_code, 400
        )
        update["note"] = "Resident reports recurrence"
        self.assertEqual(
            (await self.supervisor.post(route + "/status", json=update)).status_code, 200
        )
        self.assertEqual(
            (await self.public.post("/public/status", json=receipt)).json()["status"], "Reopened"
        )

    async def test_health_and_privacy(self):
        response = await self.public.get("/health")
        self.assertEqual(response.json()["status"], "ready")
        invalid = await self.public.post("/public/status", json={"receipt": "not-a-receipt"})
        self.assertEqual(invalid.status_code, 400)
        invalid = await self.officer.post("/analysis", json={"report": {"text": " "}})
        self.assertEqual(invalid.status_code, 422)
        a = await self.officer.post(
            "/analysis",
            json={"report": dict(school(), text="No exposed wire, only a broken lamp.")},
        )
        self.assertEqual(a.json()["urgency"], "NORMAL")
        b = await self.officer.post(
            "/analysis", json={"report": dict(school(), text="Live wire is not fixed.")}
        )
        self.assertEqual(b.json()["urgency"], "CRITICAL")
