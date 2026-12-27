import http.client
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import patch

with patch.object(sys, "path", [str(Path(__file__).resolve().parents[1] / "scripts"), *sys.path]):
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
            for path in ("/", "/app.js", "/scene.js", "/style.css", "/status", "/", "/status"):
                response = self.request(path)
                self.assertEqual(response.status, 200)
                response.read()
            spawn.assert_not_called()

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
        with patch.object(dashboard.threading, "Thread") as thread:
            submit = self.server.app.submit
            self.assertEqual(submit({"action": "build"}, token), 202)
            self.assertEqual(submit({"action": "build"}, token), 403)
            self.assertEqual(submit({"action": "build"}, self.server.app.token), 409)
            thread.return_value.start.assert_called_once()

    def test_environment_names_only(self):
        sources = [json.dumps([{"name": "ONE", "attached": True, "value": "never-return-this"},
                               {"name": "UNBOUND", "attached": False}]),
                   json.dumps([{"name": "TWO", "attached": True}]), "PATH\nONE\nUNBOUND"]
        with patch.object(dashboard, "output", side_effect=sources) as call:
            self.assertEqual(dashboard.environment("work", "mark-midas-12"), {"present": ["ONE"], "missing": ["TWO"]})
            for entry in call.call_args_list:
                self.assertIn("work", entry.args[0])
                self.assertNotIn("never-return-this", str(entry))
