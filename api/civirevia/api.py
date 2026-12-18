"""Versioned FastAPI endpoints for the local case desk."""

import asyncio
import hmac
import json
import os
import sqlite3
import time
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse

from . import schemas as schema
from .auth import TTL, Sessions
from .config import DEPTS, MODEL, ROOT
from .model import Model
from .store import NEXT, Conflict, IntegrityError, Store

BASE = "/api/v1"
COOKIE = "cv_session"


def create_app(directory=None, gateway=None, announce=False):
    app = FastAPI(
        title="Civirevia service desk",
        version="3.0.0",
        openapi_url="/api/openapi.json",
        docs_url=None,
        redoc_url=None,
    )
    store = Store(Path(directory or os.getenv("CIVI_HOME", ROOT.parent / ".local")), Model())
    auth = Sessions(announce)
    app.state.store = store
    app.state.version = 0
    app.state.sessions = auth
    public_calls = []

    @app.middleware("http")
    async def guard(request: Request, call_next):
        if gateway and not hmac.compare_digest(
            request.headers.get("x-civirevia-gateway", "").encode(), gateway.encode()
        ):
            return JSONResponse({"error": "Use the application gateway."}, 403)
        if request.url.path.startswith(BASE + "/public/"):
            now = time.monotonic()
            public_calls[:] = [t for t in public_calls if now - t < 60]
            if len(public_calls) >= 120:
                return JSONResponse({"error": "Too many requests. Try again in a minute."}, 429)
            public_calls.append(now)
        return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def validation(_, error):
        first = error.errors()[0]
        name = str(first["loc"][-1]).replace("_", " ")
        return JSONResponse({"error": f"Check {name}. {first['msg']}"}, 422)

    async def handle(_, exc):
        status = {ValueError: 400, PermissionError: 403, Conflict: 409, IntegrityError: 503}.get(
            type(exc), 503
        )
        msg = "Local storage is unavailable." if isinstance(exc, sqlite3.Error) else str(exc)
        return JSONResponse({"error": msg}, status)

    for exception in (ValueError, PermissionError, Conflict, IntegrityError, sqlite3.Error):
        app.add_exception_handler(exception, handle)

    def staff(request: Request):
        role = auth.role(request.cookies.get(COOKIE))
        if not role:
            raise HTTPException(401, "Your session ended. Sign in again.")
        return role

    def change(role, operation, payload):
        result = store.write(role, operation, payload)
        app.state.version += 1
        return result

    @app.get(BASE + "/health")
    def health():
        return {"status": "ready", "model": store.model.m["version"]}

    @app.post(BASE + "/login")
    def login(data: schema.Login, request: Request, response: Response):
        sid = auth.login(data.role, data.code)
        auth.logout(request.cookies.get(COOKIE))
        response.set_cookie(COOKIE, sid, max_age=TTL, httponly=True, samesite="strict", path="/api")
        return {"role": data.role}

    @app.get(BASE + "/session")
    def session(request: Request):
        return {"role": auth.role(request.cookies.get(COOKIE)), "departments": DEPTS}

    @app.post(BASE + "/logout")
    def logout(request: Request, response: Response):
        auth.logout(request.cookies.get(COOKIE))
        response.delete_cookie(COOKIE, path="/api")
        return {"ok": True}

    @app.post(BASE + "/public/petitions", status_code=201)
    def citizen_report(data: schema.PublicIntake):
        return change("Resident", "report", data.model_dump())

    @app.post(BASE + "/public/status", response_model=schema.PublicHistory)
    def track(data: schema.Receipt):
        return store.track(data.receipt)

    @app.post(BASE + "/public/feedback")
    def feedback(data: schema.Feedback):
        return change("Resident", "feedback", data.model_dump())

    @app.post(BASE + "/analysis")
    def analyse(data: schema.Preview, role=Depends(staff)):
        return store.insight(store.snapshot()[0], data.model_dump())

    @app.post(BASE + "/petitions", status_code=201)
    def submit(data: schema.Intake, role=Depends(staff)):
        return change(role, "submit", data.model_dump())

    @app.get(BASE + "/petitions")
    def register(role=Depends(staff)):
        reports, journal = store.snapshot()
        items = []
        for row in reports.values():
            keep = (
                "id",
                "text",
                "ward",
                "landmark",
                "asset_id",
                "department",
                "reported_at",
                "status",
                "priority",
                "relation",
                "link",
                "rev",
                "feedback",
            )
            entry = {key: row.get(key) for key in keep}
            entry["updated"] = row["timeline"][-1]["at"]
            entry["source"] = row["timeline"][0]["role"]
            items.append(entry)
        items.sort(key=lambda r: r["updated"], reverse=True)
        return {"rows": items, "audit": journal}

    @app.get(BASE + "/petitions/{uid}")
    def detail(uid: str, role=Depends(staff)):
        row = store.snapshot()[0].get(uid)
        if row is None:
            raise HTTPException(404, "Petition not found.")
        return {"row": row, "transitions": NEXT.get(row["status"], [])}

    @app.post(BASE + "/petitions/{uid}/analysis")
    def inspect(uid: str, data: schema.Restore, role=Depends(staff)):
        return store.insight(store.snapshot()[0], {"id": uid, "answer": data.answer})

    @app.post(BASE + "/petitions/{uid}/decision")
    def decide(uid: str, data: schema.Review, role=Depends(staff)):
        return change(role, "decide", dict(id=uid, **data.model_dump()))

    @app.post(BASE + "/petitions/{uid}/status")
    def update(uid: str, data: schema.Progress, role=Depends(staff)):
        return change(role, "progress", dict(id=uid, **data.model_dump()))

    @app.get(BASE + "/metrics")
    def metrics(role=Depends(staff)):
        return json.loads(MODEL.with_name("metrics.json").read_text(encoding="utf8"))

    @app.get(BASE + "/events")
    async def updates(request: Request, role=Depends(staff)):
        """Only send a change counter. Case details always use authenticated endpoints."""

        async def stream():
            version = -1
            ticks = 0
            while auth.role(request.cookies.get(COOKIE)) and not await request.is_disconnected():
                if app.state.version != version:
                    version = app.state.version
                    yield f"data: {version}\n\n"
                elif ticks % 15 == 0:
                    yield ": heartbeat\n\n"
                ticks += 1
                await asyncio.sleep(1)
            yield "event: expired\ndata: 1\n\n"

        return StreamingResponse(stream(), media_type="text/event-stream")

    return app
