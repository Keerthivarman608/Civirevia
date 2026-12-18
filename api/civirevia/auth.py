"""One-hour staff sessions. Raw access codes and cookies never enter the journal."""

import hmac
import os
import secrets
import threading
import time
from hashlib import sha256

TTL = 3600


def digest(value: str):
    return sha256(value.encode()).digest()


class Sessions:
    def __init__(self, announce=False):
        self.access = {}
        self.live = {}
        self.attempts = []
        self.lock = threading.Lock()
        for role in ("Officer", "Supervisor"):
            env = os.getenv("CIVI_" + role.upper() + "_CODE")
            code = env or secrets.token_urlsafe(12)
            if (
                not 12 <= len(code) <= 128
                or code != code.strip()
                or digest(code) in self.access.values()
            ):
                raise ValueError(
                    "Use distinct 12–128 character staff codes without surrounding whitespace."
                )
            self.access[role] = digest(code)
            if announce:
                print(
                    f"{role} code: {code if not env else 'configured by environment'}", flush=True
                )

    def login(self, role, code):
        with self.lock:
            stamp = time.monotonic()
            self.attempts = [t for t in self.attempts if stamp - t < 60]
            if len(self.attempts) >= 10:
                raise PermissionError("Too many failed attempts. Try again in a minute.")
            if role not in self.access or not hmac.compare_digest(digest(code), self.access[role]):
                self.attempts.append(stamp)
                raise PermissionError("Check the role and access code.")
            self.live = {key: v for key, v in self.live.items() if v[1] > stamp}
            sid = secrets.token_urlsafe(32)
            self.live[digest(sid)] = (role, stamp + TTL)
            return sid

    def role(self, sid):
        with self.lock:
            name, expiry = self.live.get(digest(sid or ""), (None, 0))
            return name if time.monotonic() < expiry else None

    def logout(self, sid):
        with self.lock:
            self.live.pop(digest(sid or ""), None)
