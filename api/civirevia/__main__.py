"""Bind a private API port. The Node gateway is the public entry point."""

import os
import socket

import uvicorn

from .api import create_app


def main():
    app = create_app(gateway=os.environ["CIVI_GATEWAY"], announce=True)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        sock.listen()
        print("READY", sock.getsockname()[1], flush=True)
        server = uvicorn.Server(
            uvicorn.Config(app, access_log=False, log_level="warning", timeout_graceful_shutdown=2)
        )
        server.run(sockets=[sock])


if __name__ == "__main__":
    main()
