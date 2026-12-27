#!/usr/bin/env python3
"""Linux Devsy launch and identity-checked teardown for T3 buttons."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys

PROFILES = {
    "work": ("work", "https://github.com/jyorko/work-jatt"),
    "personal": ("default", "https://github.com/joshyorko/work-jatt"),
}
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


def rocky_options(context):
    provider = json.loads(devsy(context, "provider", "list", capture=True).stdout)["harvester"]
    version = provider["config"]["version"]
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", version)
    if not match or tuple(map(int, match.groups())) < (1, 4, 0):
        raise ValueError(f"Harvester provider 1.4.0 or newer required in {context} (found {version})")
    catalog = provider["config"]["options"]["HARVESTER_IMAGE_CHOICE"]["enum"]
    images = [item["value"] for item in catalog if item.get("displayName") == "rocky-10.2"]
    if len(images) != 1:
        raise ValueError(f"Expected one imported rocky-10.2 image in {context}'s Harvester catalog")
    # 1.4.0 runs cloud-init status without sudo on the bundled profile.
    # Rocky 10.2 denies access to /run/cloud-init/cloud.cfg even after success.
    bootstrap = Path(__file__).resolve().with_name("rocky-10-webtop.yaml")
    return [
        f"HARVESTER_IMAGE_CHOICE={images[0]}",
        "HARVESTER_CLOUD_INIT_PROFILE=",
        "HARVESTER_CONTAINER_RUNTIME=podman",
        "HARVESTER_CLOUD_INIT_TEMPLATE=", "HARVESTER_USER_DATA=", f"HARVESTER_USER_DATA_FILE={bootstrap}",
        "HARVESTER_SSH_USER=kdlocpanda",
        "HARVESTER_SSH_MODE=managed", "HARVESTER_SSH_FLAGS=",
        "HARVESTER_SSH_KEY_PATH=", "HARVESTER_SSH_PUBLIC_KEY=",
    ]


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("launch", "delete"))
    parser.add_argument("profile", choices=PROFILES)
    parser.add_argument("--runtime", choices=("docker", "podman"))
    parser.add_argument("--branch", help="Launch a branch from the selected profile's repository")
    parser.add_argument("--headless", action="store_true", help="Skip opening the local IDE")
    args = parser.parse_args()
    if args.action == "delete" and (args.runtime or args.branch or args.headless):
        parser.error("delete uses the saved identity only")
    context, repository = PROFILES[args.profile]
    state = Path(os.environ.get("XDG_STATE_HOME", str(Path.home() / ".local/state"))) / "jatt-devsy" / args.profile
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (state / "operation.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        live = workspaces(context)
        if args.action == "launch":
            runtime = args.runtime or "docker"
            options = rocky_options(context) if runtime == "podman" else []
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
                       "--ide", "vscode" if args.profile == "work" else "vscode-insiders",
                       "--ide-launch", "headless" if args.headless else "auto",
                       "--init-env", f"WORK_JATT_SOCKET={socket}",
                       "--init-env", "WORK_JATT_DYNAMIC_WEBTOP_PORTS=1", "--log-level", "info", "--log-format", "text"]
            for option in options:
                command += ["--provider-option", option]
            if args.profile == "work":
                command += ["--init-env", "WORK_JATT_IMAGE=ghcr.io/jyorko/work-jatt-prebuild:latest"]
            print(f"Starting {workspace_id} ({runtime}) in Devsy context {context}", flush=True)
            try:
                devsy(context, *command)
            finally:
                matches = [w for w in workspaces(context) if w["id"] == workspace_id]
                if len(matches) == 1:
                    record = identity(matches[0])
                    if record["provider"] == "harvester" and record["repository"] == repository and record["uid"] and record["machineId"] and record["autoDelete"] is True:
                        save(path, {"context": context, "runtime": runtime, "identity": record})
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
        record = json.loads(paths[selected].read_text())
        matches = [w for w in live if w["id"] == selected]
        if record.get("context") != context or "identity" not in record or len(matches) != 1:
            raise ValueError("Missing verified launch identity; refusing deletion")
        current = identity(matches[0])
        if current != record["identity"] or current["provider"] != "harvester" or current["repository"] != repository or current["autoDelete"] is not True:
            raise ValueError("Workspace or machine identity changed; refusing deletion")
        devsy(context, "workspace", "delete", selected, "--log-level", "info", "--log-format", "text")
        if any(w["id"] == selected for w in workspaces(context)):
            raise ValueError("Workspace remains registered; retaining launch record")
        paths[selected].unlink()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
