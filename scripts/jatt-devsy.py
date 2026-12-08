#!/usr/bin/env python3
"""Linux Devsy launch and identity-checked teardown for T3 buttons."""
import argparse
import fcntl
import json
import os
from pathlib import Path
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
    args = parser.parse_args()
    context, repository = PROFILES[args.profile]
    state = Path(os.environ.get("XDG_STATE_HOME", str(Path.home() / ".local/state"))) / "jatt-devsy" / args.profile
    state.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (state / "operation.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        live = workspaces(context)
        if args.action == "launch":
            used = {w["id"] for w in live} | {p.stem for p in state.glob("*.json")}
            available = [f"mark-{name}-{number:02}" for name in NAMES for number in range(1, 100)]
            available = [name for name in available if name not in used]
            if not available:
                raise ValueError("All launcher names are in use")
            workspace_id = secrets.choice(available)
            path = state / f"{workspace_id}.json"
            save(path, {"id": workspace_id, "context": context, "pending": True})
            command = ["workspace", "up", repository, "--provider", "harvester", "--id", workspace_id,
                       "--ide", "vscode" if args.profile == "work" else "vscode-insiders", "--ide-launch", "auto",
                       "--init-env", "WORK_JATT_DYNAMIC_WEBTOP_PORTS=1", "--log-level", "info", "--log-output", "text"]
            if args.profile == "work":
                command += ["--init-env", "WORK_JATT_IMAGE=ghcr.io/jyorko/work-jatt-prebuild:latest"]
            print(f"Starting {workspace_id} in Devsy context {context}", flush=True)
            try:
                devsy(context, *command)
            finally:
                matches = [w for w in workspaces(context) if w["id"] == workspace_id]
                if len(matches) == 1:
                    record = identity(matches[0])
                    if record["provider"] == "harvester" and record["repository"] == repository and record["uid"] and record["machineId"] and record["autoDelete"] is True:
                        save(path, {"context": context, "identity": record})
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
        devsy(context, "workspace", "delete", selected, "--log-level", "info", "--log-output", "text")
        if any(w["id"] == selected for w in workspaces(context)):
            raise ValueError("Workspace remains registered; retaining launch record")
        paths[selected].unlink()


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
