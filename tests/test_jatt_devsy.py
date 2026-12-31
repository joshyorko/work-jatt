import io
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch


ROOT = Path(__file__).resolve().parents[1]
with patch.object(sys, "path", [str(ROOT / "scripts"), *sys.path]):
    main = runpy.run_path(str(ROOT / "scripts/jatt-devsy.py"))["main"]


class LauncherTests(unittest.TestCase):
    def test_requires_supported_provider(self):
        config = {"version": "v1.3.0"}
        with patch.dict(main.__globals__, devsy=Mock()) as scope:
            scope["devsy"].return_value.stdout = json.dumps({"harvester": {"config": config}})
            with self.assertRaisesRegex(ValueError, "1.4.0"):
                scope["image_options"]("work", "podman")

    def test_cancel_before_touching_devsy(self):
        for answers in ([""], ["1", "q"], ["x", "2", EOFError()]):
            with patch.dict(main.__globals__, devsy=Mock()) as scope, patch(
                "builtins.input", side_effect=answers
            ), patch("sys.argv", ["jatt", "launch"]):
                main()
                scope["devsy"].assert_not_called()

    def test_explicit_editor_preserves_profile_runtime_and_headless(self):
        for profile, context, owner, ide in (
            ("personal", "default", "joshyorko", "vscode"),
            ("work", "work", "jyorko", "vscode-insiders"),
        ):
            for runtime in ("docker", "podman"):
                for headless in (False, True):
                    with self.subTest(profile=profile, runtime=runtime, headless=headless), tempfile.TemporaryDirectory() as tmp:
                        args = ["launch", profile, "--runtime", runtime, "--ide", ide]
                        if headless:
                            args.append("--headless")
                        self.exercise(tmp, args, context, owner, ide, runtime)

    def test_invalid_editor_and_delete_editor_rejected_before_devsy(self):
        for args in (["launch", "personal", "--ide", "other"], ["delete", "work", "--ide", "vscode"]):
            with patch.dict(main.__globals__, devsy=Mock()) as scope, patch("sys.stderr", io.StringIO()):
                with self.assertRaises(SystemExit):
                    main(args)
                scope["devsy"].assert_not_called()

    def test_buttons_and_safe_teardown(self):
        buttons = json.loads((ROOT / "t3.json").read_text())["scripts"]
        self.assertEqual([b["name"] for b in buttons],
                         ["JATT", "Connect Ascent", "Restart JATT", "Update & Restart JATT", "Stop JATT"])
        self.assertEqual(buttons[1], {"name": "Connect Ascent", "command": "python3 -B scripts/connect_ascent.py",
                                      "icon": "configure"})
        for button, action in zip(buttons[2:], ("restart", "update", "stop")):
            self.assertEqual(button["command"], "python3 -B scripts/jatt_dashboard.py " + action)
            self.assertEqual(bool(button.get("autoOpenPreview")), action != "stop")
            self.assertFalse({"runOnWorktreeCreate", "runOnSettle", "stopOnSettle"} & button.keys())
        self.assertEqual(buttons[0]["name"], "JATT")
        self.assertEqual(buttons[0]["command"], "python3 -B scripts/jatt_dashboard.py")
        self.assertEqual(buttons[0]["previewUrl"], "http://127.0.0.1:18763/")
        self.assertTrue(buttons[0]["autoOpenPreview"])
        self.assertFalse({"runOnWorktreeCreate", "runOnSettle", "stopOnSettle"} & buttons[0].keys())
        for profile, context, owner, ide in (
            ("work", "work", "jyorko", "vscode"),
            ("personal", "default", "joshyorko", "vscode-insiders"),
        ):
            for runtime in ("docker", "podman"):
                with self.subTest(profile=profile, runtime=runtime), tempfile.TemporaryDirectory() as tmp:
                    args = ["launch", profile] + (["--runtime", runtime] if runtime == "podman" else [])
                    self.exercise(tmp, args, context, owner, ide, runtime)
                    self.exercise(tmp, args, context, owner, ide, runtime, interactive=True)

    def exercise(self, tmp, args, context, owner, ide, runtime, interactive=False):
        repo = f"https://github.com/{owner}/work-jatt"
        machine = {"machineId": "machine1", "autoDelete": True}
        workspace = {"id": "mark-igor-01", "uid": "uid1", "creationTimestamp": "now",
                     "provider": {"name": "harvester"}, "source": {"gitRepository": repo},
                     "machine": machine}
        settings = {"KUBECONFIG": {"value": "config"}, "HARVESTER_CONTEXT": {"value": "cluster"}}
        config = {"version": "v1.4.0", "options": {"HARVESTER_IMAGE_PIN": {}}}
        provider = {"config": config, "state": {"options": settings}}
        devsy = Mock(return_value=Mock(stdout=json.dumps({"harvester": provider})))
        cluster = Mock()
        target = "rocky" if runtime == "podman" else "ubuntu"
        base = json.loads((ROOT / "scripts/images/bases.json").read_text())[target]
        pin = {"name": "test-" + target, "base": base}
        if interactive:
            pin["cache"] = "v1"
        selected = Mock(return_value=pin)
        live = Mock(side_effect=[[], *([[workspace]] * 5), []])
        with patch.dict(os.environ, XDG_STATE_HOME=tmp), patch.dict(
            main.__globals__, devsy=devsy, workspaces=live, Cluster=cluster, selected_image=selected
        ), patch("secrets.choice", return_value=workspace["id"]), patch(
            "sys.argv", ["jatt", "launch"] if interactive else ["jatt", *args]
        ), patch("builtins.input", side_effect=[args[1], runtime] if interactive else []):
            main()
            cmd = devsy.call_args.args
            self.assertEqual(cmd[:4], (context, "workspace", "up", repo))
            self.assertEqual(cmd[cmd.index("--ide") + 1], ide)
            self.assertEqual(cmd[cmd.index("--ide-launch") + 1], "headless" if "--headless" in args else "auto")
            self.assertIn("HARVESTER_STORAGE_CLASS=longhorn-1", cmd)
            self.assertIn("WORK_JATT_DYNAMIC_WEBTOP_PORTS=1", cmd)
            self.assertEqual("WORK_JATT_IMAGE=ghcr.io/jyorko/work-jatt-prebuild:latest" in cmd,
                             context == "work" and not interactive)
            self.assertEqual(f"WORK_JATT_IMAGE=localhost/jatt-{args[1]}:v1" in cmd, interactive)
            selected.assert_called_once_with(target)
            cluster.return_value.image.assert_called_once_with(pin)
            self.assertIn(f"HARVESTER_IMAGE_PIN=default/{pin['name']}", cmd)
            self.assertIn("HARVESTER_CLOUD_INIT_PROFILE=", cmd)
            self.assertIn(f"HARVESTER_USER_DATA_FILE={ROOT / 'scripts/images/instance.yaml'}", cmd)
            self.assertIn("HARVESTER_CLOUD_INIT_TEMPLATE=", cmd)
            self.assertIn(f"HARVESTER_CONTAINER_RUNTIME={runtime}", cmd)
            self.assertIn("HARVESTER_SSH_MODE=managed", cmd)
            if runtime == "podman":
                self.assertIn("WORK_JATT_SOCKET=/run/podman/podman.sock", cmd)
            else:
                self.assertIn("WORK_JATT_SOCKET=/var/run/docker.sock", cmd)
            devsy.reset_mock()
            with patch("sys.argv", ["jatt", "delete", args[1]]), patch("builtins.input", return_value=workspace["id"]):
                machine["machineId"] = "replacement"
                with self.assertRaisesRegex(ValueError, "identity changed"):
                    main()
                devsy.assert_not_called()
                machine["machineId"] = "machine1"
                main()
                self.assertEqual(devsy.call_args.args[:4], (context, "workspace", "delete", workspace["id"]))
                self.assertFalse(list(Path(tmp).rglob("*.json")))
