#!/usr/bin/env python3
"""Local T3 dashboard for JATT. Only explicit POSTs start jobs."""
import socket

HOST = "127.0.0.1"
PORT = 18763


def reserve():
    # Queue the Desktop preview's first connection while Python loads the app.
    try:
        return socket.create_server((HOST, PORT), backlog=16)
    except OSError:
        return None


listener = reserve() if __name__ == "__main__" else None

import argparse
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import pwd
import re
import runpy
import secrets
import subprocess
import sys
import threading
import time
from datetime import datetime

from jatt_images import Cluster, RECIPES, build_options, selected_image

ROOT = Path(__file__).resolve().parent
CLI = ROOT / "jatt-devsy.py"
launch = runpy.run_path(str(CLI))
PROFILES = launch["PROFILES"]
TARGETS = {"docker": "ubuntu", "podman": "rocky"}
ID = re.compile(r"mark-[a-z]+-[0-9]{2}")
TASKS = ("environment", "diagnose", "install-t3")
START = 'cd /workspaces/work-jatt && bash .vscode/start-webtop.sh'
PORT_QUERY = """set -eu
cid=$(sudo -n docker -H unix:///var/run/docker.sock ps -q --filter "label=com.docker.compose.project=$WORK_JATT_COMPOSE_PROJECT" --filter label=com.docker.compose.service=webtop)
test -n "$cid"
sudo -n docker -H unix:///var/run/docker.sock port "$cid" 3000/tcp
"""


def local_sky():
    """Keep station coordinates on this host. GNOME weather uses radians."""
    user = pwd.getpwuid(os.getuid())
    display = user.pw_gecos.split(",")[0].split()
    now = datetime.now().astimezone()
    hour = now.hour + now.minute / 60
    city = ""
    height = math.sin(math.pi * (hour - 6) / 12)
    try:
        from gi.repository import Gio
        schema = Gio.SettingsSchemaSource.get_default().lookup("org.gnome.shell.weather", True)
        if schema:
            weather = Gio.Settings.new_full(schema, None, None)
            locations = weather.get_value("locations").unpack()
            if locations:
                station = locations[0][1]
                lat, lon = (station[4] or station[3])[0]
                city = station[0]
                day = now.timetuple().tm_yday
                tilt = math.radians(23.44) * math.sin(2 * math.pi * (day - 81) / 365)
                angle = (hour - now.utcoffset().total_seconds() / 3600 - 12) * math.pi / 12 + lon
                height = math.sin(lat) * math.sin(tilt) + math.cos(lat) * math.cos(tilt) * math.cos(angle)
    except (ImportError, AttributeError, IndexError, TypeError, ValueError, RuntimeError):
        pass
    return {"account": user.pw_name, "name": display[0] if display else user.pw_name,
            "city": city, "time": now.strftime("%H:%M %Z"), "height": round(height, 3)}


def environment(context, name):
    expected = set()
    for resource in ("env", "secret"):
        entries = json.loads(output(["devsy", resource, "list", "--context", context, "--result-format", "json"]))
        expected.update(item["name"] for item in entries if item.get("attached")
                        and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", item["name"]))
    # Only names travel out of the VM. Never interpolate configured names into a command.
    present = set(output([*workspace_ssh(context, name), "--command", "bash -c 'compgen -e'"]).splitlines())
    return {"present": sorted(expected & present), "missing": sorted(expected - present)}


def workspace_ssh(context, name):
    return ["devsy", "workspace", "ssh", name, "--context", context,
            "--no-start", "--start-services=false", "--agent-forwarding=false"]


def output(command, timeout=30):
    return subprocess.run(command, check=True, text=True, capture_output=True,
                          stdin=subprocess.DEVNULL, timeout=timeout).stdout.strip()


def provider(context):
    info = json.loads(output(["devsy", "provider", "list", "--context", context, "--result-format", "json"]))
    settings = info["harvester"]["state"]["options"]
    return Cluster(settings["KUBECONFIG"]["value"], settings["HARVESTER_CONTEXT"]["value"])


def check_request(data):
    if not isinstance(data, dict):
        return False
    action = data.get("action")
    if action == "build":
        targets = data.get("targets")
        return (set(data) == {"action", "targets"} and isinstance(targets, list)
                and 0 < len(targets) <= len(RECIPES)
                and all(isinstance(t, str) and t in RECIPES for t in targets)
                and len(set(targets)) == len(targets))
    if data.get("profile") not in tuple(PROFILES):
        return False
    if action == "launch":
        return (set(data) == {"action", "profile", "runtime", "headless"}
                and data["runtime"] in tuple(TARGETS) and type(data["headless"]) is bool)
    name = data.get("id")
    if not isinstance(name, str) or not ID.fullmatch(name):
        return False
    if action == "delete":
        return set(data) == {"action", "profile", "id", "confirm"} and data["confirm"] == name
    return action in ("webtop", *TASKS) and set(data) == {"action", "profile", "id"}


def listening(port):
    connection = http.client.HTTPConnection(HOST, port, timeout=2)
    try:
        connection.request("GET", "/")
        response = connection.getresponse()
        body = response.read(65536).lower()
        return response.status == 200 and (b"selkies" in body or b"webtop" in body)
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


def stop_local(proc):
    if proc and proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


class Dashboard:
    def __init__(self):
        self.lock = threading.Condition()
        self.revision = 0
        self.token = secrets.token_urlsafe(32)
        self.job = None
        self.inventory = {"images": {}, "machines": [], "loading": True}
        self.tunnels = {}
        self.sessions = {}
        self.tasks = {}
        self.refresh = threading.Event()
        self.sky = {}

    def inspect(self):
        images, machines, errors = {}, [], []
        self.sky = local_sky()
        for profile, (context, _) in PROFILES.items():
            try:
                cluster = provider(context)
                for target in RECIPES:
                    try:
                        pin = selected_image(target)
                        cluster.image(pin)
                        images[profile, target] = pin["name"]
                    except (ValueError, OSError, KeyError, RuntimeError, subprocess.SubprocessError):
                        images[profile, target] = None
                live = launch["workspaces"](context)
                for item in live:
                    name = item["id"]
                    if not ID.fullmatch(name):
                        continue
                    try:
                        record = launch["verified"](profile, name, live)
                    except (OSError, KeyError, ValueError):
                        continue
                    vm_id = record["identity"]["machineId"]
                    try:
                        vm = cluster.get("vm", vm_id)
                        state = vm["status"]["printableStatus"]
                    except (KeyError, OSError, ValueError, subprocess.SubprocessError):
                        state = "Unknown"
                    machines.append({"profile": profile, "id": name, "state": state,
                                     "runtime": record.get("runtime", "docker")})
            except (OSError, ValueError, KeyError, subprocess.SubprocessError):
                errors.append(profile)
        options = build_options(Cluster())
        with self.lock:
            self.inventory = {"images": {p: {t: images.get((p, t)) for t in RECIPES} for p in PROFILES},
                              "recipes": options, "launchTargets": TARGETS, "machines": machines, "errors": errors}
            self.changed()

    def changed(self):
        self.revision += 1
        self.lock.notify_all()

    def watch(self):
        while True:
            self.refresh.clear()
            self.inspect()
            self.refresh.wait(30)

    def snapshot(self):
        with self.lock:
            machines = []
            for machine in self.inventory["machines"]:
                tunnel = self.tunnels.get((machine["profile"], machine["id"]))
                port = tunnel[1] if tunnel and tunnel[0].poll() is None else None
                key = (machine["profile"], machine["id"])
                machines.append(dict(machine, port=port, tasks=self.tasks.get(key, {}).copy()))
            return dict(self.inventory, machines=machines, job=self.job, token=self.token,
                        sky=self.sky, revision=self.revision)

    def submit(self, data, token):
        with self.lock:
            if not secrets.compare_digest(self.token, token):
                return 403
            if not check_request(data):
                return 400
            action = data["action"]
            if action == "build":
                available = {r["id"] for r in self.inventory.get("recipes", []) if not r["reason"]}
                if not set(data["targets"]) <= available:
                    return 409
            key = (data.get("profile"), data.get("id"))
            task = action in TASKS
            if self.job and self.job["busy"] and (not task or self.job["action"] != "webtop"):
                return 409
            if task:
                tasks = self.tasks.setdefault(key, {})
                if tasks.get(action, {}).get("busy"):
                    return 409
                tasks[action] = {"busy": True, "start": time.time()}
            elif action == "delete" and any(t["busy"] for t in self.tasks.get(key, {}).values()):
                return 409
            self.token = secrets.token_urlsafe(32)
            if not task:
                self.job = {"busy": True, "message": "Starting…", "start": time.time(),
                            "profile": data.get("profile"), "action": action}
                if action == "build":
                    self.job["targets"] = [t for t in RECIPES if t in data["targets"]]
            self.changed()
        threading.Thread(target=self.run_task if task else self.execute, args=(data,), daemon=True).start()
        return 202

    def progress(self, message, **fields):
        with self.lock:
            self.job = dict(self.job, message=message, **fields)
            self.changed()

    def execute(self, data):
        error = None
        try:
            message = self.perform(data)
        except Exception as exc:
            # Only fixed summaries cross the HTTP boundary. Never echo provider output.
            error = type(exc).__name__
            if isinstance(exc, BlockingIOError):
                message = "A terminal operation holds this profile. Finish it and retry."
            elif data["action"] == "launch":
                message = "Launch failed. Check the image and Devsy context, then inspect the workspace."
            elif data["action"] == "build":
                message = "Prebuild failed. Previous selections are unchanged. Check Harvester capacity and the builder."
            else:
                message = "Operation failed. Verify the machine identity and Devsy connection."
        with self.lock:
            self.job = dict(self.job, busy=False, error=error, message=message, end=time.time())
            self.changed()
        self.refresh.set()

    def run_task(self, data):
        key = (data["profile"], data["id"])
        action = data["action"]
        try:
            result = self.perform(data)
        except Exception:
            result = {"error": True, "message": {
                "install-t3": "Install failed. Check the user service and workspace network, then retry.",
                "environment": "Couldn’t read Devsy names or reach the workspace. Run diagnostics.",
                "diagnose": "Couldn’t verify the workspace. Check the Devsy context and machine."
            }[action]}
        with self.lock:
            self.tasks[key][action] = dict(result, busy=False)
            self.changed()

    def perform(self, data):
        action = data["action"]
        if action == "build":
            targets = [t for t in RECIPES if t in data["targets"]]
            target = RECIPES[targets[0]]["title"]
            self.progress("Checking clean bases and capacity")
            with subprocess.Popen([sys.executable, "-Bu", str(ROOT / "jatt_images.py"), *targets],
                                  stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                  stderr=subprocess.STDOUT, text=True) as proc:
                for line in proc.stdout:
                    if line.startswith("JATT target="):
                        current = line.strip().split("=", 1)[1]
                        target = RECIPES[current]["title"]
                        self.progress(f"{target} · Booting builder", current=current)
                    if line.startswith("Provisioning and sealing"):
                        self.progress(f"{target} · Installing and sealing")
                    match = re.search(r"Export progress: (\d+)%", line)
                    if match:
                        self.progress(f"{target} · Export {match[1]}%")
                if proc.wait():
                    raise RuntimeError
            return (" / ".join(RECIPES[t]["title"] for t in targets) + " built and selected.")
        profile = data["profile"]
        context = PROFILES[profile][0]
        if action == "launch":
            args = ["launch", profile, "--runtime", data["runtime"]]
            if data["headless"]:
                args.append("--headless")
            self.progress("Checking the selected image")
            launch["main"](args, monitor=self.monitor)
            return "Workspace ready. Start Webtop from Machines."
        name = data["id"]
        key = (profile, name)
        record = launch["verified"](profile, name, launch["workspaces"](context))
        if action == "environment":
            report = environment(context, name)
            total = len(report["present"]) + len(report["missing"])
            summary = f"{len(report['present'])} of {total} attached names present" if total else "No attached names in this context."
            return {"message": summary, "environment": report}
        if action == "install-t3":
            command = "cd /workspaces/work-jatt && T3CODE_CHANNEL=nightly /bin/bash .vscode/install-t3-service.sh"
            output([*workspace_ssh(context, name), "--command", command], timeout=900)
            return {"message": "T3 service active in this workspace."}
        if action == "delete":
            self.progress(f"Deleting {name} and its disk")
            subprocess.run([sys.executable, "-B", str(CLI), "delete", profile], text=True,
                           input=name + "\n", capture_output=True, check=True)
            self.disconnect(key)
            stop_local(self.sessions.pop(key, None))
            with self.lock:
                self.tasks.pop(key, None)
            return f"Deleted {name}."
        if action == "diagnose":
            result = json.loads(output(["devsy", "workspace", "status", name, "--context", context,
                                        "--result-format", "json"]))
            state = result.get("state")
            state = state if state in ("Running", "Stopped", "Busy", "NotFound") else "Unknown"
            return {"message": f"{state} · {record['identity']['machineId']} · identity verified"}
        return self.webtop(key, context)

    def monitor(self, context, command, name, remember):
        self.progress(f"{name} · Creating VM")
        proc = subprocess.Popen(["devsy", *command, "--context", context, "--result-format", "plain"],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                text=True, start_new_session=True)
        ready = False
        try:
            for line in proc.stdout:
                for marker, stage in (("Waiting for guest IP", "Booting guest"), ("Machine ready", "Cloning checkout"),
                                      ("preparing devcontainer", "Preparing workspace"),
                                      ("running lifecycle hooks", "Installing workspace tools")):
                    if marker in line:
                        self.progress(f"{name} · {stage}")
                if line.strip().startswith("[OK]") and "up: ready" in line:
                    ready = True
                    break
            if not ready and proc.wait() != 0:
                raise RuntimeError
        finally:
            tracked = remember()
        if not tracked:
            raise ValueError("Missing identity")
        if proc.poll() is None:
            profile = next(p for p, (c, _) in PROFILES.items() if c == context)
            self.sessions[profile, name] = proc
            threading.Thread(target=proc.communicate, daemon=True).start()

    def disconnect(self, key):
        with self.lock:
            tunnel = self.tunnels.pop(key, None)
        if tunnel:
            stop_local(tunnel[0])

    def webtop(self, key, context):
        _, name = key
        existing = self.tunnels.get(key)
        if existing and existing[0].poll() is None and listening(existing[1]):
            return "Webtop is connected."
        self.disconnect(key)
        self.progress(f"{name} · Starting Webtop")
        ssh = workspace_ssh(context, name)
        output([*ssh, "--command", START], timeout=900)
        published = output([*ssh, "--command", PORT_QUERY])
        match = re.search(r"(?m)^127\.0\.0\.1:(\d+)\s*$", published)
        if not match or not 0 < int(match[1]) < 65536:
            raise ValueError("No private guest port")
        self.progress(f"{name} · Connecting to guest port {match[1]}")
        # Devsy reaches the sibling on the private Compose network, even when
        # the guest's published port differs between launches.
        with socket.socket() as sock:
            sock.bind((HOST, 0))
            port = sock.getsockname()[1]
        proc = subprocess.Popen([*ssh, "--forward-ports", f"{HOST}:{port}:webtop:3000"],
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            if proc.poll() is not None:
                break
            if listening(port) and proc.poll() is None:
                with self.lock:
                    self.tunnels[key] = (proc, port)
                return f"{name} · Webtop ready on port {port}"
            time.sleep(0.5)
        stop_local(proc)
        raise RuntimeError("Tunnel failed")


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def allowed(self):
        return self.headers.get_all("Host") == [self.server.address] and self.client_address[0] == HOST

    def reply(self, code, payload=b"", mime="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if not self.allowed():
            return self.reply(403)
        if self.path == "/events":
            return self.events()
        if self.path == "/status":
            return self.reply(200, json.dumps(self.server.app.snapshot()).encode())
        if self.path == "/health":
            return self.reply(200, b'{"app":"jatt-v1"}')
        assets = {"/": ("index.html", "text/html; charset=utf-8"),
                  "/scene.js": ("scene.js", "text/javascript"),
                  "/app.js": ("app.js", "text/javascript"), "/style.css": ("style.css", "text/css")}
        if self.path not in assets:
            return self.reply(404)
        file, mime = assets[self.path]
        self.reply(200, (ROOT / "dashboard" / file).read_bytes(), mime)

    def events(self):
        if self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
            return self.reply(403)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        app = self.server.app
        revision = -1
        try:
            while True:
                with app.lock:
                    changed = app.lock.wait_for(lambda: revision != app.revision, timeout=12)
                    revision = app.revision
                data = "data: " + json.dumps(app.snapshot()) if changed else ": keep alive"
                self.wfile.write((data + "\n\n").encode())
        except OSError:
            return

    def do_POST(self):
        if (not self.allowed() or self.path != "/action"
                or self.headers.get_all("Origin") != ["http://" + self.server.address]
                or self.headers.get_content_type() != "application/json"):
            return self.reply(403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 1024 or self.headers.get("Transfer-Encoding"):
                return self.reply(400)
            data = json.loads(self.rfile.read(length))
            self.reply(self.server.app.submit(data, self.headers.get("X-JATT-Token", "")))
        except (TypeError, ValueError):
            self.reply(400)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    if listener is None:
        conn = http.client.HTTPConnection(HOST, PORT, timeout=2)
        try:
            conn.request("GET", "/health")
            if conn.getresponse().read(64) == b'{"app":"jatt-v1"}':
                print("JATT is already running.")
                return
        except (http.client.HTTPException, OSError):
            pass
        finally:
            conn.close()
        sys.exit(f"JATT cannot start. Port {PORT} is already in use.")
    server = ThreadingHTTPServer((HOST, PORT), Handler, bind_and_activate=False)
    server.socket.close()
    server.socket = listener
    server.address = f"{HOST}:{PORT}"
    server.app = Dashboard()
    threading.Thread(target=server.app.watch, daemon=True).start()
    print("JATT at http://" + server.address, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        for key in list(server.app.tunnels):
            server.app.disconnect(key)


if __name__ == "__main__":
    main()
