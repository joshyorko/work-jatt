#!/usr/bin/env python3
"""Local T3 dashboard for JATT. Only explicit POSTs start jobs."""
import socket
import sys

HOST = "127.0.0.1"
PORT = 18763


def reserve():
    # Queue the Desktop preview's first connection while Python loads the app.
    try:
        return socket.create_server((HOST, PORT), backlog=16)
    except OSError:
        return None


listener = reserve() if __name__ == "__main__" and len(sys.argv) == 1 else None

import argparse
import hashlib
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
import struct
import subprocess
import threading
import time
from datetime import datetime

from jatt_images import Cluster, RECIPES, build_options, selected_image
from jatt_ascent import ASCENT_FILES, ascent_root, verified_bytes
import jatt_passage
import jatt_runtime

ROOT = Path(__file__).resolve().parent
CLI = ROOT / "jatt-devsy.py"
launch = runpy.run_path(str(CLI))
PROFILES = launch["PROFILES"]
IDES = launch["IDES"]
TARGETS = {"docker": "ubuntu", "podman": "rocky"}
ID = re.compile(r"mark-[a-z]+-[0-9]{2}")
TASKS = ("environment", "diagnose", "install-t3")
START = 'cd /workspaces/work-jatt && bash .vscode/start-webtop.sh'
PORT_QUERY = """set -eu
cid=$(sudo -n docker -H unix:///var/run/docker.sock ps -q --filter "label=com.docker.compose.project=$WORK_JATT_COMPOSE_PROJECT" --filter label=com.docker.compose.service=webtop)
test -n "$cid"
sudo -n docker -H unix:///var/run/docker.sock port "$cid" 3000/tcp
"""
T3_PORT = """export XDG_RUNTIME_DIR=/run/user/$(id -u)
systemctl --user is-active --quiet t3code.service &&
  jq -er '.port | select(type == "number")' "$HOME/.t3/userdata/server-runtime.json" """
DISCOVER = f"""if port=$({T3_PORT} 2>/dev/null); then echo "t3=$port"; fi
if port=$({PORT_QUERY} 2>/dev/null); then echo "webtop=$port"; fi"""
PAIR = '"$HOME/.local/bin/t3" auth pairing create --ttl 5m --label JATT --json'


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


def workspace_identity(profile, record):
    value = json.dumps([profile, record["identity"]], sort_keys=True).encode()
    return hashlib.sha256(value).hexdigest()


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
    if "ide" in data and data["ide"] not in tuple(IDES):
        return False
    if action == "launch":
        return (set(data) - {"ide", "webtop"} == {"action", "profile", "runtime", "headless"}
                and type(data.get("webtop", False)) is bool
                and data["runtime"] in tuple(TARGETS) and type(data["headless"]) is bool)
    name = data.get("id")
    if not isinstance(name, str) or not ID.fullmatch(name):
        return False
    if action in ("webtop", "open-ide") and "identity" in data:
        data = data.copy()
        identity = data.pop("identity")
        if not isinstance(identity, str) or not re.fullmatch(r"[0-9a-f]{64}", identity):
            return False
    if action == "open-ide":
        return set(data) == {"action", "profile", "id", "ide"}
    if action == "delete":
        return set(data) == {"action", "profile", "id", "confirm"} and data["confirm"] == name
    return action in ("webtop", "pair", *TASKS) and set(data) == {"action", "profile", "id"}


def listening(port, service="webtop"):
    connection = http.client.HTTPConnection(HOST, port, timeout=2)
    try:
        connection.request("GET", "/")
        response = connection.getresponse()
        body = response.read(65536).lower()
        if service == "t3":
            return response.status == 200 and b"t3 code" in body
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
        self.instance = secrets.token_hex(12)
        self.stopping = False
        self.pairing = 0
        self.token = secrets.token_urlsafe(32)
        self.job = None
        self.inventory = {"images": {}, "machines": [], "loading": True}
        self.tunnels = {}
        self.identities = {}
        self.connect_lock = threading.Lock()
        self.sessions = {}
        self.tasks = {}
        self.refresh = threading.Event()
        self.sky = {}
        self.skyport_first = False
        self.inventory_enabled = threading.Event()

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
                        # Devsy can retain a workspace after its Harvester VM is gone.
                        # Only a confirmed absence should remove the machine from view.
                        vm = cluster.get("vm", vm_id, missing_ok=True)
                        if vm is None:
                            continue
                        state = vm["status"]["printableStatus"]
                    except (KeyError, OSError, ValueError, subprocess.SubprocessError):
                        state = "Unknown"
                    key = (profile, name)
                    identity = workspace_identity(profile, record)
                    if self.identities.get(key, identity) != identity:
                        with self.lock:
                            if any(t["busy"] for t in self.tasks.get(key, {}).values()):
                                continue
                            self.tasks.pop(key, None)
                        for service in ("webtop", "t3"):
                            self.disconnect((*key, service))
                    self.identities[key] = identity
                    machines.append({"profile": profile, "id": name, "identity": identity, "state": state,
                                     "runtime": record.get("runtime", "docker")})
                    if state == "Running" and not (self.job and self.job["busy"]):
                        if not all(self.local_port(key, service) for service in ("t3", "webtop")):
                            self.restore(key, context)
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
        if self.skyport_first:
            self.inventory_enabled.wait()
        while not self.stopping:
            self.refresh.clear()
            self.inspect()
            self.refresh.wait(30)

    def snapshot(self):
        with self.lock:
            machines = []
            for machine in self.inventory["machines"]:
                key = (machine["profile"], machine["id"])
                machines.append(dict(machine, port=self.local_port(key, "webtop"),
                                     t3=self.local_port(key, "t3"), tasks=self.tasks.get(key, {}).copy()))
            return dict(self.inventory, machines=machines, job=self.job, token=self.token,
                        skyportFirst=self.skyport_first, localOnly=self.skyport_first and not self.inventory_enabled.is_set(),
                        ides=IDES, ideDefaults=launch["DEFAULT_IDE"],
                        sky=self.sky, revision=self.revision, instance=self.instance)

    def begin_stop(self):
        with self.lock:
            if self.stopping or self.pairing or (self.job and self.job["busy"]) or any(
                    task["busy"] for group in self.tasks.values() for task in group.values()):
                return False
            self.stopping = True
            self.refresh.set()
            return True

    def submit(self, data, token):
        with self.lock:
            if self.stopping:
                return 409
            if not secrets.compare_digest(self.token, token):
                return 403
            if not check_request(data) or data["action"] == "pair":
                return 400
            action = data["action"]
            if action == "build":
                available = {r["id"] for r in self.inventory.get("recipes", []) if not r["reason"]}
                if not set(data["targets"]) <= available:
                    return 409
            key = (data.get("profile"), data.get("id"))
            if action in ("open-ide", "webtop"):
                if key[0] in self.inventory.get("errors", []) or not any(
                        (m["profile"], m["id"]) == key and m["state"] == "Running"
                        and m.get("identity") == data.get("identity") for m in self.inventory["machines"]):
                    return 409
            task = action in TASKS
            if self.job and self.job["busy"] and (not task or self.job["action"] != "webtop"):
                return 409
            if task:
                tasks = self.tasks.setdefault(key, {})
                if tasks.get(action, {}).get("busy"):
                    return 409
                tasks[action] = {"busy": True, "start": time.time()}
            elif action in ("delete", "open-ide") and any(t["busy"] for t in self.tasks.get(key, {}).values()):
                return 409
            self.token = secrets.token_urlsafe(32)
            if not task:
                self.job = {"busy": True, "message": "Starting…", "start": time.time(),
                            "profile": data.get("profile"), "action": action}
                if action in ("open-ide", "webtop"):
                    self.job.update(workspace=key[1], identity=data.get("identity"))
                if action == "build":
                    self.job["targets"] = [t for t in RECIPES if t in data["targets"]]
                if action == "launch":
                    self.job["webtop"] = data.get("webtop", False)
            self.changed()
        threading.Thread(target=self.run_task if task else self.execute, args=(data,), daemon=True).start()
        return 202

    def progress(self, message, **fields):
        with self.lock:
            self.job = dict(self.job, message=message, **fields)
            self.changed()

    def phase(self, name, message, **fields):
        with self.lock:
            phases = self.job.setdefault("phases", {}).copy()
            phases.setdefault(name, round(time.time() - self.job["start"], 2))
            self.job = dict(self.job, phases=phases, message=message, **fields)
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
            elif data["action"] == "launch" and self.job.get("phases", {}).get("workspace") is not None:
                message = "Workspace ready. Webtop couldn’t connect. Retry from Machines."
            elif data["action"] == "launch":
                message = "Launch failed. Check the image and Devsy context, then inspect the workspace."
            elif data["action"] == "open-ide":
                message = f"Couldn’t open {IDES[data['ide']]}. Check the local editor and the running Devsy workspace."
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
            if "ide" in data:
                args.extend(["--ide", data["ide"]])
            if data["headless"]:
                args.append("--headless")
            self.progress("Checking the selected image")
            name = launch["main"](args, monitor=self.monitor)
            if data.get("webtop"):
                return self.webtop((profile, name), context, started=True)
            return "Workspace ready. Open the editor or Webtop from Machines."
        name = data["id"]
        key = (profile, name)
        if action == "open-ide":
            ide = data["ide"]
            self.progress(f"{name} · Opening {IDES[ide]}")
            with launch["operation"](profile):
                self.verify_target(data, context)
                output([*workspace_ssh(context, name), "--command", "true"])
                self.monitor(context, ["workspace", "up", name, "--ide", ide, "--ide-launch", "auto",
                                       "--log-level", "info", "--log-format", "text"], name)
            return f"Requested {IDES[ide]} for {name}."
        record = self.verify_target(data, context)
        if action == "environment":
            report = environment(context, name)
            total = len(report["present"]) + len(report["missing"])
            summary = f"{len(report['present'])} of {total} attached names present" if total else "No attached names in this context."
            return {"message": summary, "environment": report}
        if action == "install-t3":
            command = "cd /workspaces/work-jatt && T3CODE_CHANNEL=nightly /bin/bash .vscode/install-t3-service.sh"
            output([*workspace_ssh(context, name), "--command", command], timeout=900)
            remote = output([*workspace_ssh(context, name), "--command", T3_PORT])
            self.forward(key, context, "t3", int(remote))
            return {"message": "T3 service active in this workspace."}
        if action == "delete":
            self.progress(f"Deleting {name} and its disk")
            subprocess.run([sys.executable, "-B", str(CLI), "delete", profile], text=True,
                           input=name + "\n", capture_output=True, check=True)
            for service in ("webtop", "t3"):
                self.disconnect((*key, service))
            for session in self.sessions.pop(key, []):
                stop_local(session)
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

    def monitor(self, context, command, name, remember=None):
        if remember:
            self.phase("create", f"{name} · Creating VM", workspace=name)
            if self.job.get("webtop"):
                command.extend(["--init-env", "WORK_JATT_OPEN_WEBTOP=1"])
        proc = subprocess.Popen(["devsy", *command, "--context", context, "--result-format", "plain"],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                text=True, start_new_session=True)
        ready = False
        try:
            for line in proc.stdout:
                for marker, stage in (("Waiting for guest IP", "Booting guest"), ("Machine ready", "Cloning checkout"),
                                      ("running initializeCommand", "Initializing checkout"),
                                      ("preparing devcontainer", "Preparing workspace"),
                                      ("injecting agent", "Connecting agent"),
                                      ("running lifecycle hooks", "Configuring workspace")):
                    if marker in line and "[OK]" not in line:
                        self.phase(stage, f"{name} · {stage}")
                if line.strip().startswith("[OK]") and "up: ready" in line:
                    ready = True
                    break
            if not ready and proc.wait() != 0:
                raise RuntimeError
        finally:
            tracked = remember() if remember else True
        if not tracked:
            raise ValueError("Missing identity")
        self.phase("workspace", f"{name} · Workspace ready")
        self.refresh.set()
        if proc.poll() is None:
            profile = next(p for p, (c, _) in PROFILES.items() if c == context)
            key = (profile, name)
            self.sessions[key] = [p for p in self.sessions.get(key, []) if p.poll() is None] + [proc]
            threading.Thread(target=proc.communicate, daemon=True).start()
        return name

    def verify_target(self, data, context):
        profile = data["profile"]
        record = launch["verified"](profile, data["id"], launch["workspaces"](context))
        if "identity" in data and workspace_identity(profile, record) != data["identity"]:
            raise ValueError("Workspace replaced")
        return record

    def ready_port(self, identity, service, port):
        with self.lock:
            machine = next((m for m in self.inventory["machines"] if m.get("identity") == identity), None)
            if not machine or machine["state"] != "Running" or machine["profile"] in self.inventory.get("errors", []):
                return False
            key = (machine["profile"], machine["id"])
            if self.local_port(key, service) != port:
                return False
        try:
            self.verify_target(machine, PROFILES[key[0]][0])
        except (OSError, ValueError, KeyError, subprocess.SubprocessError):
            return False
        if not listening(port, service):
            return False
        with self.lock:
            return (machine in self.inventory["machines"] and key[0] not in self.inventory.get("errors", [])
                    and self.local_port(key, service) == port)

    def disconnect(self, key):
        with self.lock:
            tunnel = self.tunnels.pop(key, None)
        if tunnel:
            stop_local(tunnel[0])

    def local_port(self, key, service):
        tunnel = self.tunnels.get((*key, service))
        return tunnel[1] if tunnel and tunnel[0].poll() is None else None

    def restore(self, key, context):
        # Probe only already-running, identity-checked workspaces. Never start a
        # service to discover it or use a URL supplied by the workspace.
        try:
            lines = output([*workspace_ssh(context, key[1]), "--command", DISCOVER]).splitlines()
        except (OSError, subprocess.SubprocessError):
            return
        for line in lines:
            match = re.fullmatch(r"(t3=|webtop=127\.0\.0\.1:)(\d{1,5})", line)
            if match:
                service = "t3" if line.startswith("t3=") else "webtop"
                try:
                    self.forward(key, context, service, int(match[2]) if service == "t3" else 3000)
                except (OSError, ValueError, RuntimeError):
                    continue

    def pair(self, data, token):
        key = (data["profile"], data["id"])
        with self.lock:
            if not secrets.compare_digest(self.token, token):
                return 403, b""
            port = self.local_port(key, "t3")
            if self.stopping or not port or (self.job and self.job["busy"]):
                return 409, b""
            self.pairing += 1
            self.token = secrets.token_urlsafe(32)
            self.changed()
        profile, name = key
        context = PROFILES[profile][0]
        try:
            launch["verified"](profile, name, launch["workspaces"](context))
            if not listening(port, "t3"):
                return 409, b""
            # Return only to the requesting browser, never via events, jobs or logs.
            result = json.loads(output([*workspace_ssh(context, name), "--command", PAIR]))
            value = result.get("credential", result.get("token")) if isinstance(result, dict) else None
            if not isinstance(value, str) or not value:
                return 502, b""
            return 200, json.dumps({"token": value}).encode()
        except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError):
            return 502, b""
        finally:
            with self.lock:
                self.pairing -= 1

    def forward(self, key, context, service, remote_port):
        with self.connect_lock:
            if self.stopping:
                raise RuntimeError("Dashboard stopping")
            existing = self.local_port(key, service)
            if existing and listening(existing, service):
                return existing
            self.disconnect((*key, service))
            return self.open_tunnel(key, context, service, remote_port)

    def open_tunnel(self, key, context, service, remote_port):
        if not 0 < remote_port < 65536:
            raise ValueError("Invalid port")
        remote = f"{HOST}:{remote_port}" if service == "t3" else "webtop:3000"
        ssh = workspace_ssh(context, key[1])
        with socket.socket() as sock:
            sock.bind((HOST, 0))
            port = sock.getsockname()[1]
        proc = subprocess.Popen([*ssh, "--forward-ports", f"{HOST}:{port}:{remote}"],
                                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(60):
            if proc.poll() is not None:
                break
            if listening(port, service) and proc.poll() is None:
                with self.lock:
                    self.tunnels[(*key, service)] = (proc, port)
                    self.changed()
                return port
            time.sleep(0.25)
        stop_local(proc)
        raise RuntimeError("Tunnel failed")

    def webtop(self, key, context, started=False):
        _, name = key
        if not started:
            self.phase("desktop", f"{name} · Starting Webtop")
            published = output([*workspace_ssh(context, name), "--command",
                                START + " >&2 && " + PORT_QUERY], timeout=900)
            if not re.search(r"(?m)^127\.0\.0\.1:\d+\s*$", published):
                raise ValueError("No private guest port")
        self.phase("tunnel", f"{name} · Connecting to Webtop")
        port = self.forward(key, context, "webtop", 3000)
        self.phase("connected", f"{name} · Webtop connected", port=port)
        return f"{name} · Webtop connected"


# Read only the named, verified inputs from Josh's local Ascent project.
# The private model and motion files never enter the public dashboard tree.
ASCENT = ascent_root()
CONTENT = jatt_runtime.content_root(ROOT.parent)


def ascent_asset(route):
    name, expected = ASCENT_FILES[route]
    data = verified_bytes(ASCENT, name, expected)
    if data is None:
        return None
    if name.endswith(".js"):
        # These two verified Ascent modules expose their helpers only inside the game.
        if route == "/ascent/assembly.js":
            data += b"\nexport {coat};"
        if route == "/ascent/arsenal.js":
            data += b"\nexport {preset};"
        return data.replace(b"from 'three'", b"from '/three.module.min.js'"), "text/javascript"
    return data, "model/gltf-binary"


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
        if self.path in ('/voyage-worker.js', '/player-worker.js'):
            # No DOM, storage, nested workers, action or inventory endpoints.
            scene = f'http://{self.server.address}/scene/'
            policy = (f"default-src 'none'; script-src {scene}; connect-src {scene} blob:; "
                      "img-src blob:; worker-src 'none'; frame-ancestors 'none'")
        else:
            policy = "default-src 'self'; connect-src 'self' blob:; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
        self.send_header("Content-Security-Policy", policy)
        self.end_headers()
        try:
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            # Closing a visit can cancel several concurrent model transfers.
            self.close_connection = True

    def do_GET(self):
        if not self.allowed():
            return self.reply(403)
        if self.path == "/events":
            return self.events()
        if self.path == "/status":
            return self.reply(200, json.dumps(self.server.app.snapshot()).encode())
        if self.path == "/health":
            return self.reply(200, b'{"app":"jatt-v1"}')
        if self.path == "/skyport.json":
            ready = all(verified_bytes(ASCENT, *item) is not None for item in ASCENT_FILES.values())
            info = {"ascent": ready}
            if ready and jatt_passage.verified(ASCENT, 'suit.js') is not None:
                info['passage'] = True
            if ready and CONTENT:
                files, packs = jatt_runtime.resolve(CONTENT)
                self.server.scene_files = files
                info.update(packs)
            return self.reply(200, json.dumps(info).encode())
        if self.path.startswith('/scene/'):
            if self.headers.get('Sec-Fetch-Site') != 'same-origin':
                return self.reply(403)
            name = self.path[len('/scene/'):]
            if name.startswith(('map/', 'ascent/', 'tower/')):
                asset = jatt_runtime.resource(name, getattr(self.server, 'scene_files', {}), ROOT / 'dashboard')
                return self.reply(200, *asset) if asset else self.reply(404)
            if name == 'features.json':
                return self.reply(200, json.dumps(jatt_passage.capabilities(ASCENT)).encode())
            if name in ('three.module.min.js', 'three.core.min.js', 'voyage.js'):
                return self.reply(200, (ROOT / 'dashboard' / name).read_bytes(), 'text/javascript')
            asset = jatt_passage.resource(ASCENT, name)
            return self.reply(200, *asset) if asset else self.reply(404)
        service = re.fullmatch(r"/connect/([0-9a-f]{64})/(t3|webtop)/(\d{1,5})", self.path)
        if service:
            if self.headers.get("Sec-Fetch-Site") != "same-origin" or self.headers.get("Sec-Fetch-User") != "?1":
                return self.reply(403)
            identity, kind, port = service.groups()
            if not self.server.app.ready_port(identity, kind, int(port)):
                return self.reply(409, b"Connection changed. Return to JATT and retry.", "text/plain")
            self.send_response(303)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Location", f"http://{HOST}:{int(port)}/")
            self.end_headers()
            return
        if self.path in ASCENT_FILES:
            if self.headers.get("Sec-Fetch-Site") != "same-origin":
                return self.reply(403)
            asset = ascent_asset(self.path)
            return self.reply(200, *asset) if asset else self.reply(404)
        assets = {"/": ("index.html", "text/html; charset=utf-8"),
                  "/arena.js": ("arena.js", "text/javascript"),
                  "/free-flight.js": ("free-flight.js", "text/javascript"),
                  "/places.js": ("places.js", "text/javascript"),
                  "/west-landing.js": ("west-landing.js", "text/javascript"),
                  "/west-interior.js": ("west-interior.js", "text/javascript"),
                  "/handling.js": ("handling.js", "text/javascript"),
                  "/harbor.js": ("harbor.js", "text/javascript"),
                  "/waterfront.js": ("waterfront.js", "text/javascript"),
                  "/sunset.webp": ("sunset.webp", "image/webp"),
                  "/coast.webp": ("coast.webp", "image/webp"),
                  "/asphalt.webp": ("asphalt.webp", "image/webp"),
                  "/pilot.js": ("pilot.js", "text/javascript"),
                  "/motion.js": ("motion.js", "text/javascript"),
                  "/voyage-worker.js": ("voyage-worker.js", "text/javascript"),
                  "/player-worker.js": ("player-worker.js", "text/javascript"),
                  "/player-host.js": ("player-host.js", "text/javascript"),
                  "/play-menu.js": ("play-menu.js", "text/javascript"),
                  "/engine-sound.js": ("engine-sound.js", "text/javascript"),
                  "/debug.js": ("debug.js", "text/javascript"),
                  "/debug-state.js": ("debug-state.js", "text/javascript"),
                  "/passage.js": ("passage.js", "text/javascript"),
                  "/civilian.js": ("civilian.js", "text/javascript"),
                  "/ascent-adapter.js": ("ascent-adapter.js", "text/javascript"),
                  "/avatars.js": ("avatars.js", "text/javascript"),
                  "/combat.js": ("combat.js", "text/javascript"),
                  "/bund.webp": ("bund.webp", "image/webp"),
                  "/wardens.js": ("wardens.js", "text/javascript"),
                  "/three.module.min.js": ("three.module.min.js", "text/javascript"),
                  "/three.core.min.js": ("three.core.min.js", "text/javascript"),
                  "/sparring.js": ("sparring.js", "text/javascript"),
                  "/forge.js": ("forge.js", "text/javascript"),
                  "/hardware.js": ("hardware.js", "text/javascript"),
                  "/flight.js": ("flight.js", "text/javascript"),
                  "/scene.js": ("scene.js", "text/javascript"),
                  "/destinations.js": ("destinations.js", "text/javascript"),
                  "/app.js": ("app.js", "text/javascript"), "/style.css": ("style.css", "text/css")}
        route = re.sub(r"^(\/west-(?:landing|interior)\.js)\?retry=\d+$", r"\1", self.path)
        if route not in assets:
            return self.reply(404)
        file, mime = assets[route]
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
            token = self.headers.get("X-JATT-Token", "")
            app = self.server.app
            if app.skyport_first and not app.inventory_enabled.is_set():
                if data != {"action": "load-machines"} or not secrets.compare_digest(token, app.token):
                    return self.reply(403)
                app.inventory_enabled.set()
                return self.reply(202)
            if check_request(data) and data["action"] == "pair":
                return self.reply(*self.server.app.pair(data, token))
            self.reply(self.server.app.submit(data, token))
        except (TypeError, ValueError):
            self.reply(400)


def control_address():
    # Linux abstract sockets disappear on exit. Scope commands to this checkout.
    checkout = hashlib.sha256(os.fsencode(ROOT)).hexdigest()
    return f"\0jatt-{os.getuid()}-{PORT}-{checkout}"


def same_user(sock):
    _, uid, _ = struct.unpack("3i", sock.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
    return uid == os.getuid()


def accept_stop(control, server):
    while True:
        conn, _ = control.accept()
        with conn:
            try:
                conn.settimeout(2)
                if not same_user(conn) or conn.recv(16) != b"stop":
                    continue
                if not server.app.begin_stop():
                    conn.sendall(b"busy")
                    continue
                server.shutdown()
                server.closed.wait()
                control.close()
                conn.sendall(b"stopped")
                return
            except OSError:
                if server.app.stopping:
                    return


def stop_dashboard():
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(60)
        try:
            client.connect(control_address())
        except ConnectionRefusedError:
            probe = reserve()
            if probe is None:
                sys.exit("Another checkout or an older server owns the port. Stop it in its JATT terminal first.")
            probe.close()
            print("JATT is already stopped.")
            return
        if not same_user(client):
            sys.exit("This JATT server belongs to another user.")
        client.sendall(b"stop")
        reply = client.recv(16)
        if reply == b"busy":
            sys.exit("JATT is busy. Finish the active job or task and try again.")
        if reply != b"stopped":
            sys.exit("Could not confirm JATT stopped.")
        print("JATT stopped.")


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT.parent, text=True).strip()


def clean_main():
    if git("branch", "--show-current") != "main" or git("status", "--porcelain"):
        sys.exit("Update requires a clean main checkout. No code was changed.")
    return git("rev-parse", "HEAD")


def update_target():
    head = clean_main()
    git("fetch", "--no-tags", "origin", "refs/heads/main")
    target = git("rev-parse", "FETCH_HEAD")
    if git("merge-base", head, target) != head:
        sys.exit("Local main has commits outside origin/main. JATT is unchanged.")
    return head, target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", nargs="?", choices=("stop", "restart", "update"))
    args = parser.parse_args()
    if args.action:
        target = update_target() if args.action == "update" else None
        stop_dashboard()
        if args.action == "stop":
            return
        if target:
            head, revision = target
            if clean_main() != head:
                sys.exit("Checkout changed during update. JATT stopped. Check main and restart.")
            subprocess.run(["git", "merge", "--ff-only", revision], cwd=ROOT.parent, check=True)
        os.execv(sys.executable, [sys.executable, "-B", str(Path(__file__).resolve())])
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
    # A local preference keeps games offline until the user requests the
    # regular machine monitor, including its existing forward discovery.
    if (ROOT.parent / '.git' / 'jatt-skyport-first').is_file():
        server.app.skyport_first = True
        server.app.sky = local_sky()
    server.closed = threading.Event()
    with socket.socket(socket.AF_UNIX) as control:
        control.bind(control_address())
        control.listen(2)
        worker = threading.Thread(target=accept_stop, args=(control, server), daemon=True)
        worker.start()
        threading.Thread(target=server.app.watch, daemon=True).start()
        print("JATT at http://" + server.address, flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.server_close()
            with server.app.connect_lock:
                for key in list(server.app.tunnels):
                    server.app.disconnect(key)
            server.closed.set()
            if server.app.stopping:
                worker.join()


if __name__ == "__main__":
    main()
