"""Serve only the standalone prop and bundled Three.js on loopback."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

here = Path(__file__).resolve().parent
dashboard = here.parents[1] / "scripts/dashboard"
files = {"/": here / "beacon.html", "/beacon.js": here / "beacon.js",
         "/three.module.min.js": dashboard / "three.module.min.js",
         "/three.core.min.js": dashboard / "three.core.min.js"}


class Fixture(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}" or self.path not in files:
            return self.send_error(404)
        data = files[self.path].read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html" if self.path == "/" else "text/javascript")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    with HTTPServer(("127.0.0.1", 0), Fixture) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
