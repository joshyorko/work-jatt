"""Exercise the actual guest cache script without a daemon or a registry."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1] / "scripts"), *sys.path]):
    import jatt_images as images


ENGINE = r"""#!/usr/bin/env python3
import json, os, sys
from pathlib import Path

engine = Path(sys.argv[0]).name
args = sys.argv[1:]
with open("calls", "a") as log:
    print(json.dumps([engine, *args]), file=log)
fail = os.environ["FAIL"]
if args[0] == "pull" and fail == "pull":
    sys.exit(1)
if args[:2] == ["image", "inspect"]:
    ref = args[-1]
    image_id = json.loads(os.environ["IDS"])[ref]
    if fail == "missing" and ref.startswith("localhost/"):
        sys.exit(1)
    if fail == ("tag-id" if ref.startswith("localhost/") else "source-id"):
        image_id = "sha256:" + "0" * 64
    print(image_id.removeprefix("sha256:") if engine == "podman" else image_id, 100)
elif args[0] == "run":
    if fail == "tool":
        sys.exit(1)
    print(f"JATT {args[-1]}_codex=codex-cli 1")
    print(f"JATT {args[-1]}_claude=Claude 2")
elif args[0] not in ("pull", "tag", "ps", "volume", "system"):
    sys.exit(2)
"""


class CacheTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for engine in ("docker", "podman"):
            stub = self.root / engine
            stub.write_text(ENGINE)
            stub.chmod(0o755)
        df = self.root / "df"
        df.write_text("#!/bin/sh\necho 5000000000\n")
        df.chmod(0o755)
        self.pins = json.loads((images.INPUTS / "containers.json").read_text())
        (self.root / "cache.sh").write_bytes((images.INPUTS / "cache.sh").read_bytes())

    def run_cache(self, engine, fail=""):
        ids = {}
        for role, pin in self.pins.items():
            image_id = pin["source"].split("@")[1] if engine == "docker" else pin["config"]
            ids[pin["source"]] = ids[f"localhost/jatt-{role}:v1"] = image_id
        script, hashes = images.cache_inputs()
        self.assertEqual(set(hashes), {"cache.sh", "containers.json"})
        runtime = "docker" if engine == "docker" else "/usr/local/bin/devsy-podman"
        log = self.root / "calls"
        log.write_text("")
        result = subprocess.run(["bash", "-eu"], input=script, text=True, cwd=self.root, capture_output=True,
                                env=dict(PATH=f"{self.root}:{os.environ['PATH']}", HOME=str(self.root),
                                         runtime=runtime, IDS=json.dumps(ids), FAIL=fail))
        calls = [json.loads(line) for line in log.read_text().splitlines()]
        self.assertTrue(calls, result.stderr)
        self.assertEqual({call[0] for call in calls}, {engine})
        self.assertFalse(any("build" in call or "prune" in call for call in calls))
        return result, [call[1:] for call in calls]

    def test_both_engines_pull_and_verify_three_pins_offline(self):
        for engine in ("docker", "podman"):
            with self.subTest(engine=engine):
                result, calls = self.run_cache(engine)
                self.assertEqual(result.returncode, 0, result.stderr)
                expected = []
                for role, pin in self.pins.items():
                    tag = f"localhost/jatt-{role}:v1"
                    expected.extend([["pull", "--platform", "linux/amd64", pin["source"]],
                                     ["tag", pin["source"], tag]])
                    self.assertIn(f"JATT {role}_source={pin['source']}\n", result.stdout)
                    image_id = pin["source"].split("@")[1] if engine == "docker" else pin["config"]
                    self.assertIn(f"JATT {role}={image_id} 100\n", result.stdout)
                self.assertEqual([c for c in calls if c[0] in ("pull", "tag")], expected)
                runs = [c for c in calls if c[0] == "run"]
                self.assertEqual(len(runs), 2)
                for role, run in zip(("personal", "work"), runs):
                    self.assertEqual(run[:-2], ["run", "--rm", "--pull=never", "--network", "none", "--user",
                                                "vscode", "--entrypoint", "/bin/bash", f"localhost/jatt-{role}:v1", "-ec"])
                    self.assertIn("/opt/jatt/codex/bin/codex --version", run[-2])
                    self.assertIn("/opt/jatt/claude --version", run[-2])

    def test_failed_pull_missing_tag_wrong_ids_or_broken_tool_stop_bake(self):
        for engine in ("docker", "podman"):
            for failure in ("pull", "missing", "source-id", "tag-id", "tool"):
                with self.subTest(engine=engine, failure=failure):
                    result, calls = self.run_cache(engine, failure)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn("JATT available_bytes=", result.stdout)
                    if failure in ("pull", "source-id"):
                        self.assertFalse(any(c[0] == "tag" for c in calls))
                    if failure != "tool":
                        self.assertFalse(any(c[0] == "run" for c in calls))

    def test_invalid_work_pin_stops_before_cluster_or_state_changes(self):
        for bad in (None, self.pins["personal"], dict(self.pins["work"], config=""),
                    dict(self.pins["work"], source=images.CONTAINERS["work"] + ":latest")):
            (self.root / "containers.json").write_text(json.dumps(dict(self.pins, work=bad)))
            with patch.object(images, "INPUTS", self.root), patch.object(images, "Cluster") as cluster, \
                    patch.object(sys, "argv", ["bake"]), patch.dict(os.environ, XDG_STATE_HOME=str(self.root)):
                with self.assertRaisesRegex(RuntimeError, "work GHCR pin"):
                    images.main()
                cluster.assert_not_called()
                self.assertFalse(images.image_state().parent.exists())

    def test_dashboard_disables_prebuild_if_pins_unavailable(self):
        cluster = Mock()
        with patch.object(images, "cache_inputs", side_effect=RuntimeError):
            self.assertTrue(all("GHCR" in option["reason"] for option in images.build_options(cluster)))
        cluster.image.assert_not_called()

    def test_provision_records_sources_and_versions_without_transferring_a_build_context(self):
        plan = Mock(builder_vm_name="fixture")
        cache_script, _ = images.cache_inputs()
        seal = "".join(f"JATT {key}=fixture\n" for key in
                       ("git", "os", "runtime", "compose", "kernel", "qemu", "host", "machine"))
        for target, engine in (("rocky", "podman"), ("ubuntu", "docker")):
            with self.subTest(target=target):
                result, _ = self.run_cache(engine)
                result.check_returncode()
                result.stdout += seal + "JATT sealed=yes\n"
                with patch.object(subprocess, "run", side_effect=[Mock(returncode=0), result]) as ssh:
                    versions = images.provision(plan, "192.0.2.1", self.root / "key", target, cache_script)
                self.assertEqual(ssh.call_count, 2)
                script = ssh.call_args.kwargs["input"]
                self.assertNotIn("Dockerfile", script)
                subprocess.run(["bash", "-n"], input=script, text=True, check=True)
                for role, pin in self.pins.items():
                    self.assertEqual(versions[f"{role}_source"], pin["source"])
                self.assertEqual(versions["work_codex"], "codex-cli 1")
                self.assertEqual(versions["personal_claude"], "Claude 2")
