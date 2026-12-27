"""Exercise initializeCommand and the sibling Compose project in separate processes."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class WebtopSocketTests(unittest.TestCase):
    def test_cached_workspace_is_profile_specific_and_never_pulls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            profile = root / ".devcontainer/webtop"
            shutil.copytree(ROOT / ".devcontainer/webtop", profile, ignore=shutil.ignore_patterns(".env"))
            run = ["bash", profile / "initialize.sh", root]
            env = {"PATH": os.environ["PATH"], "HOME": tmp}
            image = "localhost/jatt-personal:v1"
            for _ in range(2):
                subprocess.run(run, check=True, env=dict(env, WORK_JATT_IMAGE=image))
                settings = (profile / ".env").read_text().splitlines()
                self.assertIn("WORK_JATT_IMAGE=" + image, settings)
                self.assertIn("WORK_JATT_PULL_POLICY=never", settings)
                self.assertEqual(settings.count("WEBTOP_IMAGE=localhost/jatt-webtop:v1"), 1)
            result = subprocess.run(run, env=dict(env, WORK_JATT_IMAGE="localhost/jatt-work:v1"),
                                    capture_output=True)
            self.assertNotEqual(result.returncode, 0)

    def test_fresh_and_reused_profile(self):
        with tempfile.TemporaryDirectory() as tmp:
            checkout = Path(tmp).resolve()
            dev = checkout / ".devcontainer"
            profile = dev / "webtop"
            shutil.copytree(ROOT / ".devcontainer/webtop", profile, ignore=shutil.ignore_patterns(".env"))
            shutil.copy(ROOT / ".devcontainer/compose.yaml", dev)
            env = {"PATH": os.environ["PATH"], "HOME": tmp}
            config = json.loads((ROOT / ".devcontainer/devcontainer.json").read_text())
            command = ["docker", "compose", "--profile", "desktop"]
            for name in config["dockerComposeFile"]:
                command.extend(["-f", str(dev / name)])
            for socket in ("", "/run/podman/podman.sock", "/var/run/docker.sock"):
                subprocess.run(["bash", profile / "initialize.sh", checkout], check=True,
                               env=dict(env, WORK_JATT_SOCKET=socket, WORK_JATT_DYNAMIC_WEBTOP_PORTS="1"))
                settings = (profile / ".env").read_text()
                self.assertEqual(settings.count("WORK_JATT_SOCKET="), 1)
                self.assertIn("WEBTOP_HTTP_PORT=0", settings)
                self.assertIn("WEBTOP_HTTPS_PORT=0", settings)
                output = subprocess.check_output(command + ["config", "--format", "json"], cwd=tmp, env=env)
                services = json.loads(output)["services"]
                primary = services["work-jatt"]
                mounts = {v["target"]: v["source"] for v in primary["volumes"]}
                self.assertEqual(mounts["/var/run/docker.sock"], socket or "/var/run/docker.sock")
                desktop = {v["target"]: v["source"] for v in services["webtop"]["volumes"]}
                self.assertNotIn("/var/run/docker.sock", desktop)
                self.assertEqual(desktop["/workspaces/work-jatt"], str(checkout))
                self.assertEqual(desktop["/webtop-extensions"], str(profile / "extensions"))
            rejected = subprocess.run(["bash", profile / "initialize.sh", checkout],
                                      env=dict(env, WORK_JATT_SOCKET="/etc"), capture_output=True)
            self.assertNotEqual(rejected.returncode, 0)
            self.assertEqual((profile / ".env").read_text(), settings)
