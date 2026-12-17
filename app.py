"""Start the local petition desk with python app.py."""
import json
import sqlite3
import sys
import webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import database
from evaluate import evaluate
from model import Classifier, analyse, read_csv

ROOT = Path(__file__).parent
FILES = {"/": ("index.html","text/html"), "/style.css": ("style.css","text/css"),
         "/app.js": ("app.js","text/javascript")}


class Handler(BaseHTTPRequestHandler):
    def send(self, data, code=200, mime="application/json"):
        if not isinstance(data,bytes):
            data = json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type",mime+"; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)

    def local(self):
        return self.headers.get("Host") in [f"127.0.0.1:{self.server.server_port}",
                                            f"localhost:{self.server.server_port}"]

    def do_GET(self):
        if not self.local() or self.path not in FILES:
            return self.send({"error":"Unknown page."},404)
        filename,mime = FILES[self.path]
        self.send((ROOT/filename).read_bytes(),mime=mime)

    def do_POST(self):
        if (not self.local() or self.headers.get_content_type()!="application/json"
                or self.headers.get("Origin") != "http://"+self.headers["Host"]):
            return self.send({"error":"Use the local dashboard."},403)
        try:
            size = int(self.headers.get("Content-Length","0"))
            if not 0 < size <= 25000:
                raise ValueError("Invalid request size.")
            form = json.loads(self.rfile.read(size))
            if not isinstance(form,dict):
                raise ValueError("Invalid form.")
            with closing(database.connect()) as db, db:
                if self.path == "/register":
                    result = {"items":database.register(db),"departments":list(model.words)}
                elif self.path == "/analyse":
                    q = database.validate(form.get("report"))
                    answer = database.checked(form.get("answer",""),40)
                    result = analyse(model,q,database.history(db),answer)
                elif self.path == "/review":
                    result = database.review(db,model,form)
                elif self.path == "/detail":
                    result = database.get_report(db,form.get("id"))
                elif self.path == "/scores":
                    result = evaluate(model,rows)
                else:
                    return self.send({"error":"Unknown action."},404)
            self.send(result)
        except (ValueError,TypeError,RecursionError) as error:
            self.send({"error":str(error)},400)
        except sqlite3.Error:
            self.send({"error":"Could not access the local database. Close other copies and retry."},503)


if __name__ == "__main__":
    rows = read_csv("petitions.csv")
    model = Classifier(rows)
    with closing(database.connect()) as connection:
        database.setup(connection)
    try:
        server = ThreadingHTTPServer(("127.0.0.1",8501),Handler)
    except OSError:
        server = ThreadingHTTPServer(("127.0.0.1",0),Handler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print("Civirevia  |  Open",url," |  Press Ctrl+C to stop",flush=True)
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
