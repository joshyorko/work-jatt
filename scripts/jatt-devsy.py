#!/usr/bin/env python3
"""Linux Devsy launch and identity-checked teardown for T3 buttons."""
import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys

from jatt_images import Cluster, INPUTS, selected_image

PROFILES = {
    "work": ("work", "https://github.com/jyorko/work-jatt"),
    "personal": ("default", "https://github.com/joshyorko/work-jatt"),
}
IDES = {"vscode": "VS Code", "vscode-insiders": "VS Code Insiders"}
DEFAULT_IDE = {"work": "vscode", "personal": "vscode-insiders"}
NAMES = ("midas", "striker", "silver", "friday", "jarvis", "hulkbuster", "heartbreaker", "shotgun", "gemini", "redsnapper", "igor", "bones")


def devsy(context, *args, capture=False):
    return subprocess.run(
        ["devsy", *args, "--context", context, "--result-format", "json" if capture else "plain"],
        check=True, text=True, stdout=subprocess.PIPE if capture else None,
    )


def workspaces(context):
    result = json.loads(devsy(context, "workspace", "list", capture=True).stdout)
    if not isinstance(result, list):
        raise ValueError("Unexpected Devsy workspace list response")
    return result


def choose(title, choices):
    print(f"\n{title}")
    for i, (_, label) in enumerate(choices, 1):
        print(f"  {i}  {label}")
    while True:
        try:
            answer = input("Choose 1 or 2 (Enter cancels) > ").strip().lower()
        except EOFError:
            return None
        if answer in ("", "q", "cancel"):
            return None
        for i, (key, label) in enumerate(choices, 1):
            if answer in (str(i), key, label.split()[0].lower()):
                return key
        print("Please choose a listed option.")


def image_options(context, runtime):
    provider = json.loads(devsy(context, "provider", "list", capture=True).stdout)["harvester"]
    version = provider["config"]["version"]
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", version)
    if not match or tuple(map(int, match.groups())) < (1, 4, 0):
        raise ValueError(f"Harvester provider 1.4.0 or newer required in {context} (found {version})")
    settings = provider["state"]["options"]
    cluster = Cluster(settings["KUBECONFIG"]["value"], settings["HARVESTER_CONTEXT"]["value"])
    target = "rocky" if runtime == "podman" else "ubuntu"
    pin = selected_image(target)
    if pin["base"] != json.loads((INPUTS / "bases.json").read_text())[target]:
        raise ValueError(f"Incorrect base for {target}")
    cluster.image(pin)
    # Provider 1.4.0 uses the pin for VM creation. The UI's image choice enum
    # can be older than a fresh export, so resolve the pin directly per launch.
    if "HARVESTER_IMAGE_PIN" not in provider["config"]["options"]:
        raise ValueError("The Harvester provider does not support pinned images")
    print(f"Verified Harvester image {pin['name']}", flush=True)
    options = [
        f"HARVESTER_IMAGE_PIN=default/{pin['name']}",
        "HARVESTER_CLOUD_INIT_PROFILE=",
        f"HARVESTER_CONTAINER_RUNTIME={runtime}",
        "HARVESTER_CLOUD_INIT_TEMPLATE=", "HARVESTER_USER_DATA=", f"HARVESTER_USER_DATA_FILE={INPUTS / 'instance.yaml'}",
        "HARVESTER_SSH_USER=devsy",
        "HARVESTER_SSH_MODE=managed", "HARVESTER_SSH_FLAGS=",
        "HARVESTER_SSH_KEY_PATH=", "HARVESTER_SSH_PUBLIC_KEY=",
    ]
    return options, pin.get("cache") == "v1"


def identity(workspace):
    return {
        "id": workspace["id"], "uid": workspace["uid"],
        "creationTimestamp": workspace["creationTimestamp"],
        "provider": workspace["provider"]["name"],
        "repository": workspace["source"]["gitRepository"],
        "machineId": workspace["machine"]["machineId"],
        "autoDelete": workspace["machine"]["autoDelete"],
    }


def save(path, value):
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n")
    temporary.replace(path)


def state_dir(profile):
    return Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "jatt-devsy" / profile


@contextmanager
def operation(profile):
    state = state_dir(profile)
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (state / "operation.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield state


def verified(profile, selected, live):
    context, repository = PROFILES[profile]
    path = state_dir(profile) / f"{selected}.json"
    record = json.loads(path.read_text())
    matches = [w for w in live if w["id"] == selected]
    if record.get("context") != context or "identity" not in record or len(matches) != 1:
        raise ValueError("Missing verified launch identity; refusing operation")
    current = identity(matches[0])
    if current != record["identity"] or current["provider"] != "harvester" or current["repository"] != repository or current["autoDelete"] is not True:
        raise ValueError("Workspace or machine identity changed; refusing operation")
    return record


def main(argv=None, monitor=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("launch", "delete"))
    parser.add_argument("profile", nargs="?", choices=PROFILES)
    parser.add_argument("--runtime", choices=("docker", "podman"))
    parser.add_argument("--branch", help="Launch a branch from the selected profile's repository")
    parser.add_argument("--ide", choices=IDES, help="Override this profile's editor for this workspace")
    parser.add_argument("--headless", action="store_true", help="Skip opening the local IDE")
    args = parser.parse_args(argv)
    if args.action == "delete" and (not args.profile or args.runtime or args.branch or args.ide or args.headless):
        parser.error("delete requires a profile and uses the saved identity only")
    if not args.profile:
        args.profile = choose("Launch JATT", [(p, f"{p.title()} · {IDES[args.ide or DEFAULT_IDE[p]]}") for p in PROFILES])
        if not args.profile:
            return
        args.runtime = args.runtime or choose("VM and container runtime", [
            ("docker", "Ubuntu Stonking + Docker"), ("podman", "Rocky 10.2 + Podman")])
        if not args.runtime:
            return
    context, repository = PROFILES[args.profile]
    with operation(args.profile) as state:
        live = workspaces(context)
        if args.action == "launch":
            runtime = args.runtime or "docker"
            options, cached = image_options(context, runtime)
            socket = "/run/podman/podman.sock" if runtime == "podman" else "/var/run/docker.sock"
            source = repository
            if args.branch:
                if not re.fullmatch(r"[a-zA-Z0-9./_-]+", args.branch):
                    raise ValueError("Unsupported Devsy Git branch")
                source += "@" + args.branch
            used = {w["id"] for w in live} | {p.stem for p in state.glob("*.json")}
            available = [f"mark-{name}-{number:02}" for name in NAMES for number in range(1, 100)]
            available = [name for name in available if name not in used]
            if not available:
                raise ValueError("All launcher names are in use")
            workspace_id = secrets.choice(available)
            path = state / f"{workspace_id}.json"
            save(path, {"id": workspace_id, "context": context, "pending": True})
            command = ["workspace", "up", source, "--provider", "harvester", "--id", workspace_id,
                       "--provider-option", "HARVESTER_STORAGE_CLASS=longhorn-1",
                       "--ide", args.ide or DEFAULT_IDE[args.profile],
                       "--ide-launch", "headless" if args.headless else "auto",
                       "--init-env", f"WORK_JATT_SOCKET={socket}",
                       "--init-env", "WORK_JATT_DYNAMIC_WEBTOP_PORTS=1", "--log-level", "info", "--log-format", "text"]
            for option in options:
                command += ["--provider-option", option]
            if cached:
                command += ["--init-env", f"WORK_JATT_IMAGE=localhost/jatt-{args.profile}:v1"]
            elif args.profile == "work":
                command += ["--init-env", "WORK_JATT_IMAGE=ghcr.io/jyorko/work-jatt-prebuild:latest"]
            print(f"Starting {workspace_id} ({runtime}) in Devsy context {context}", flush=True)
            def remember():
                matches = [w for w in workspaces(context) if w["id"] == workspace_id]
                if len(matches) == 1:
                    record = identity(matches[0])
                    if record["provider"] == "harvester" and record["repository"] == repository and record["uid"] and record["machineId"] and record["autoDelete"] is True:
                        save(path, {"context": context, "runtime": runtime, "identity": record})
                        return True
                return False

            if monitor:
                return monitor(context, command, workspace_id, remember)
            else:
                try:
                    devsy(context, *command)
                finally:
                    remember()
            return
        records = sorted(state.glob("*.json"))
        if not records:
            raise ValueError("No workspace tracked by this profile")
        for path in records:
            print(path.stem)
        selected = input("Enter the exact workspace ID to permanently delete its workspace and machine (blank cancels): ").strip()
        if not selected:
            return
        paths = {p.stem: p for p in records}
        if selected not in paths:
            raise ValueError("That workspace is not tracked by this profile")
        verified(args.profile, selected, workspaces(context))
        devsy(context, "workspace", "delete", selected, "--log-level", "info", "--log-format", "text")
        if any(w["id"] == selected for w in workspaces(context)):
            raise ValueError("Workspace remains registered; retaining launch record")
        paths[selected].unlink()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (ValueError, KeyError, RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
