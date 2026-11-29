import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("PORT", "4173"))


class StagePlotHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def redirect_to_editor(self):
        self.send_response(302)
        self.send_header("Location", "/app/")
        self.end_headers()

    def do_GET(self):
        if self.path == "/":
            return self.redirect_to_editor()
        super().do_GET()

    def do_HEAD(self):
        if self.path == "/":
            return self.redirect_to_editor()
        super().do_HEAD()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", PORT), StagePlotHandler) as server:
        print(f"StagePlotPirate running at http://localhost:{PORT}", flush=True)
        server.serve_forever()
