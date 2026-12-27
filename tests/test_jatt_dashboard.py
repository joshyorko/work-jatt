import http.client
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
with patch.object(sys, "path", [str(ROOT / "scripts"), *sys.path]):
    import jatt_dashboard as dashboard


class DashboardTest(unittest.TestCase):
    def setUp(self):
        self.server = dashboard.ThreadingHTTPServer(("127.0.0.1", 0), dashboard.Handler)
        self.server.address = "127.0.0.1:" + str(self.server.server_port)
        self.server.app = dashboard.Dashboard()
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": .01}, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def request(self, path="/", payload=None, **headers):
        connection = http.client.HTTPConnection(self.server.address, timeout=5)
        self.addCleanup(connection.close)
        if payload is None:
            connection.request("GET", path, headers=headers)
        else:
            options = {"Origin": "http://" + self.server.address, "X-JATT-Token": self.server.app.token,
                       "Content-Type": "application/json", **headers}
            connection.request("POST", path, json.dumps(payload), options)
        return connection.getresponse()

    def test_open_status_reload_do_not_start_jobs(self):
        with patch.object(dashboard.subprocess, "Popen") as spawn:
            for path in ("/", "/app.js", "/wardens.js", "/three.module.min.js", "/three.core.min.js", "/flight.js", "/pilot.js", "/forge.js", "/combat.js", "/arena.js", "/bund.webp", "/sparring.js", "/hardware.js", "/scene.js", "/style.css", "/status", "/", "/status"):
                response = self.request(path)
                self.assertEqual(response.status, 200)
                response.read()
            spawn.assert_not_called()

    def test_local_flight_assets_are_scoped_and_verified(self):
        route = "/ascent/flight.glb"
        with patch.object(dashboard, "ASCENT", ROOT):
            self.assertEqual(self.request(route).status, 403)
            self.assertEqual(self.request(route, **{"Sec-Fetch-Site": "cross-site"}).status, 403)
            self.assertEqual(self.request(route, **{"Sec-Fetch-Site": "same-origin"}).status, 404)
            self.assertEqual(self.request("/ascent/../README.md", **{"Sec-Fetch-Site": "same-origin"}).status, 404)
            with patch.dict(dashboard.ASCENT_FILES, {route: ("README.md", "0" * 64)}):
                self.assertIsNone(dashboard.ascent_asset(route))
            payload = (ROOT / "README.md").read_bytes()
            with patch.dict(dashboard.ASCENT_FILES, {route: ("README.md", dashboard.hashlib.sha256(payload).hexdigest())}):
                response = self.request(route, **{"Sec-Fetch-Site": "same-origin"})
                self.assertEqual(response.status, 200)
                self.assertEqual(response.getheader("Cache-Control"), "no-store")
                self.assertEqual(response.read(), payload)

    def test_flight_code_requires_local_origin_and_matching_pin(self):
        same_origin = {"Sec-Fetch-Site": "same-origin"}
        content = b"import * as T from 'three'"
        digest = dashboard.hashlib.sha256(content).hexdigest()
        for asset in ("physics", "propulsion", "emitter", "shell"):
            route = f"/ascent/{asset}.js"
            with self.subTest(route=route):
                filename, pin = dashboard.ASCENT_FILES[route]
                self.assertRegex(pin, r"^[a-f0-9]{64}$")
                self.assertEqual(self.request(route).status, 403)
                self.assertEqual(self.request(route, **{"Sec-Fetch-Site": "cross-site"}).status, 403)
                with patch.object(Path, "read_bytes", return_value=content):
                    self.assertEqual(self.request(route, **same_origin).status, 404)
                    with patch.dict(dashboard.ASCENT_FILES, {route: (filename, digest)}):
                        response = self.request(route, **same_origin)
                        self.assertEqual(response.status, 200)
                        self.assertIn("text/javascript", response.getheader("Content-Type"))
                        self.assertEqual(response.read(), b"import * as T from '/three.module.min.js'")

    def test_stop_refuses_jobs_tasks_and_pairing_and_blocks_new_requests(self):
        app = self.server.app
        self.assertEqual(self.request("/action", {"action": "stop"}).status, 400)
        app.job = {"busy": True}
        self.assertFalse(app.begin_stop())
        app.job["busy"] = False
        task = {"busy": True}
        app.tasks["work", "mark-midas-12"] = {"install-t3": task}
        self.assertFalse(app.begin_stop())
        task["busy"] = False
        app.pairing = 1
        self.assertFalse(app.begin_stop())
        app.pairing = 0
        self.assertTrue(app.begin_stop())
        data = {"profile": "work", "id": "mark-midas-12"}
        self.assertEqual(app.submit(dict(data, action="diagnose"), app.token), 409)
        self.assertEqual(app.pair(dict(data, action="pair"), app.token)[0], 409)
        self.assertEqual(self.request("/action", {"action": "stop"}).status, 409)

    def test_live_status_reconnect(self):
        response = self.request("/events")
        self.assertEqual(response.getheader("Content-Type"), "text/event-stream")
        first = json.loads(response.readline().removeprefix(b"data: "))
        self.assertIsNone(first["job"])
        self.assertEqual(self.request("/events", **{"Sec-Fetch-Site": "cross-site"}).status, 403)

    def test_tasks_independent_of_webtop_and_scoped_to_profile(self):
        app = self.server.app
        app.job = {"busy": True, "action": "webtop", "message": "Preparing desktop"}
        data = {"action": "diagnose", "profile": "personal", "id": "mark-midas-12"}
        with patch.object(dashboard.threading, "Thread"):
            self.assertEqual(app.submit(data, app.token), 202)
            self.assertEqual(app.submit(data, app.token), 409)
            self.assertEqual(app.submit(dict(data, action="environment"), app.token), 202)
        self.assertEqual(app.job["message"], "Preparing desktop")
        self.assertEqual(list(app.tasks), [("personal", "mark-midas-12")])

    def test_reject_foreign_host_origin_token_and_paths(self):
        self.assertEqual(self.request(Host="unexpected.example").status, 403)
        self.assertEqual(self.request("/../jatt_dashboard.py").status, 404)
        for headers in ({"Origin": "https://elsewhere.test"}, {"X-JATT-Token": "invalid"},
                        {"Host": "elsewhere.test"}, {"Content-Type": "text/plain"}):
            self.assertEqual(self.request("/action", {"action": "build"}, **headers).status, 403)

    def test_fixed_actions_and_exact_confirmation(self):
        operation = {"profile": "work", "id": "mark-midas-12"}
        for action in ("environment", "install-t3", "webtop", "diagnose"):
            self.assertTrue(dashboard.check_request(dict(operation, action=action)))
        for invalid in (dict(operation, action="shell"), dict(operation, action="delete", confirm="wrong"),
                        dict(operation, action="webtop", url="https://elsewhere.test"),
                        dict(operation, action="webtop", id="../bad"),
                        {"action": "launch", "profile": "unknown", "runtime": "docker", "headless": True}):
            self.assertEqual(self.request("/action", invalid).status, 400)

    def test_duplicate_submission_and_replay(self):
        token = self.server.app.token
        self.server.app.inventory["recipes"] = [{"id": "ubuntu", "reason": ""}]
        data = {"action": "build", "targets": ["ubuntu"]}
        with patch.object(dashboard.threading, "Thread") as thread:
            submit = self.server.app.submit
            self.assertEqual(submit(data, token), 202)
            self.assertEqual(submit(data, token), 403)
            self.assertEqual(submit(data, self.server.app.token), 409)
            thread.return_value.start.assert_called_once()

    def test_build_requires_explicit_available_recipes(self):
        app = self.server.app
        app.inventory["recipes"] = [{"id": "rocky", "reason": "Missing base"}]
        for targets in (None, [], "ubuntu", ["unknown"], ["--output"], ["rocky", "rocky"], [{}]):
            self.assertEqual(app.submit({"action": "build", "targets": targets}, app.token), 400)
        self.assertEqual(app.submit({"action": "build"}, app.token), 400)
        self.assertEqual(app.submit({"action": "build", "targets": ["rocky"]}, app.token), 409)

    def test_dashboard_runs_only_chosen_targets_in_recipe_order(self):
        app = self.server.app
        for targets in (["ubuntu"], ["rocky"], ["ubuntu", "rocky"]):
            ordered = [name for name in dashboard.RECIPES if name in targets]
            with self.subTest(targets=targets), patch.object(dashboard.subprocess, "Popen") as spawn:
                proc = spawn.return_value.__enter__.return_value
                proc.stdout = [line for name in ordered for line in
                               (f"JATT target={name}\n", "  Export progress: 20% Importing\n")]
                proc.wait.return_value = 0
                app.job = {}
                app.perform({"action": "build", "targets": targets})
                self.assertEqual(spawn.call_args.args[0][3:], ordered)
                self.assertEqual(app.job["current"], ordered[-1])
                self.assertIn("Export 20%", app.job["message"])

    def test_environment_names_only(self):
        sources = [json.dumps([{"name": "ONE", "attached": True, "value": "never-return-this"},
                               {"name": "UNBOUND", "attached": False}]),
                   json.dumps([{"name": "TWO", "attached": True}]), "PATH\nONE\nUNBOUND"]
        with patch.object(dashboard, "output", side_effect=sources) as call:
            self.assertEqual(dashboard.environment("work", "mark-midas-12"), {"present": ["ONE"], "missing": ["TWO"]})
            for entry in call.call_args_list:
                self.assertIn("work", entry.args[0])
                self.assertNotIn("never-return-this", str(entry))

    def test_open_webtop_is_opt_in(self):
        data = {"action": "launch", "profile": "work", "runtime": "docker", "headless": True}
        app = self.server.app
        app.job = {}
        with patch.dict(dashboard.launch, main=Mock(return_value="mark-midas-12")), patch.object(app, "webtop") as open_desktop:
            app.perform(data)
            open_desktop.assert_not_called()
            self.assertTrue(dashboard.check_request(dict(data, webtop=True)))
            self.assertFalse(dashboard.check_request(dict(data, webtop="1")))
            app.perform(dict(data, webtop=True))
            open_desktop.assert_called_once_with(("work", "mark-midas-12"), "work", started=True)

    def test_pairing_response_never_enters_status(self):
        app = self.server.app
        key = ("work", "mark-midas-12")
        app.tunnels[(*key, "t3")] = (Mock(**{"poll.return_value": None}), 42001)
        data = {"action": "pair", "profile": key[0], "id": key[1]}
        with patch.dict(dashboard.launch, verified=Mock(), workspaces=Mock()), patch.object(
                dashboard, "listening", return_value=True), patch.object(
                dashboard, "output", return_value='{"token":"synthetic-pairing-value"}') as command:
            token = app.token
            self.assertEqual(app.pair(data, "wrong")[0], 403)
            command.assert_not_called()
            result = self.request("/action", data)
            self.assertEqual(result.status, 200)
            self.assertEqual(json.load(result)["token"], "synthetic-pairing-value")
            self.assertEqual(app.pair(data, token)[0], 403)
            self.assertNotIn("synthetic-pairing-value", json.dumps(app.snapshot()))
            self.assertEqual(command.call_count, 1)

    def test_pairing_accepts_current_t3_credential_and_rejects_invalid_responses(self):
        app = self.server.app
        app.tunnels["work", "mark-midas-12", "t3"] = (Mock(**{"poll.return_value": None}), 42001)
        data = {"action": "pair", "profile": "work", "id": "mark-midas-12"}
        with patch.dict(dashboard.launch, verified=Mock(), workspaces=Mock()), patch.object(
                dashboard, "listening", return_value=True), patch.object(dashboard, "output") as command:
            command.return_value = json.dumps({"credential": "synthetic-value", "scopes": [], "id": "fixture"})
            self.assertEqual(json.load(self.request("/action", data)), {"token": "synthetic-value"})
            self.assertNotIn("synthetic-value", json.dumps(app.snapshot()))
            for malformed in ("{}", "null", '{"credential":""}', '{"credential":123}', "not json"):
                command.return_value = malformed
                self.assertEqual(self.request("/action", data).status, 502)

    def test_discovery_uses_verified_machine_and_fixed_services(self):
        app = self.server.app
        key = ("personal", "mark-midas-12")
        with patch.object(dashboard, "output", return_value="t3=3773\nwebtop=127.0.0.1:43211\nurl=other"), \
             patch.object(app, "forward") as forward:
            app.restore(key, "default")
            self.assertEqual([c.args for c in forward.call_args_list],
                             [(key, "default", "t3", 3773), (key, "default", "webtop", 3000)])
