import http.client
from contextlib import nullcontext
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
            pages = (
                "/", "/app.js", "/wardens.js", "/three.module.min.js", "/three.core.min.js",
                "/flight.js", "/pilot.js", "/free-flight.js", "/handling.js", "/harbor.js",
                "/places.js", "/west-landing.js", "/west-interior.js", "/west-interior.js?retry=1",
                "/skyport.json", "/avatars.js", "/civilian.js", "/motion.js", "/ascent-adapter.js",
                "/player-host.js", "/player-worker.js", "/play-menu.js", "/engine-sound.js", "/debug.js", "/debug-state.js",
                "/waterfront.js", "/sunset.webp", "/coast.webp", "/asphalt.webp", "/forge.js",
                "/combat.js", "/arena.js", "/bund.webp", "/sparring.js", "/hardware.js",
                "/scene.js", "/destinations.js", "/style.css", "/status", "/", "/status",
            )
            for path in pages:
                response = self.request(path)
                self.assertEqual(response.status, 200)
                response.read()
            spawn.assert_not_called()

    def test_skyport_first_requires_explicit_authenticated_inventory_request(self):
        app = self.server.app
        self.assertFalse(app.snapshot()['skyportFirst'])
        app.skyport_first = True
        with patch.object(app, 'submit') as submit, patch.object(app, 'pair') as pair:
            self.assertTrue(json.load(self.request('/status'))['localOnly'])
            request = {'action': 'load-machines'}
            for rejected in ({'action': 'pair'}, {'action': 'launch'}, dict(request, id='extra')):
                self.assertEqual(self.request('/action', rejected).status, 403)
            self.assertEqual(self.request('/action', request, **{'X-JATT-Token':'wrong'}).status, 403)
            self.assertEqual(self.request('/action', request, Origin='https://example.org').status, 403)
            self.assertFalse(app.inventory_enabled.is_set())
            self.assertEqual(self.request('/action', request).status, 202)
            self.assertTrue(app.inventory_enabled.is_set())
            self.assertFalse(app.snapshot()['localOnly'])
            submit.assert_not_called()
            pair.assert_not_called()

    def test_passage_motion_revision_is_all_or_nothing(self):
        provider = dashboard.jatt_passage
        files = dict(provider.MOTION_REVISION)
        def read(root, name, pin):
            return b'ok' if files.get(Path(name).name) == pin else None
        with patch.object(provider, 'verified_bytes', read):
            self.assertEqual(provider.verified(ROOT, 'suit.js'), b'ok')
            files.pop('performance.js')
            self.assertIsNone(provider.verified(ROOT, 'suit.js'))
            self.assertIsNone(provider.verified(ROOT, 'motion.js'))
            for name in ('motion.js', 'suit.js'):
                files[name] = provider.FILES[name][1]
                self.assertEqual(provider.verified(ROOT, name), b'ok')
            self.assertIsNone(provider.verified(ROOT, 'performance.js'))

    def test_skyport_reports_only_complete_local_compatibility(self):
        with patch.object(dashboard, "ASCENT", ROOT), patch.object(dashboard, 'CONTENT', None), patch.dict(dashboard.ASCENT_FILES, {}, clear=True):
            route = "/ascent/test.js"
            good = dashboard.hashlib.sha256((ROOT / "README.md").read_bytes()).hexdigest()
            for name, pin, ready in [("absent",good,False),("README.md","0"*64,False),
                                     ("README.md",good,True),("absent",good,False)]:
                dashboard.ASCENT_FILES[route]=(name,pin)
                self.assertEqual(json.load(self.request("/skyport.json")), {"ascent": ready})

    def test_player_is_confined_to_reviewed_scene_files(self):
        policy = self.request('/player-worker.js').getheader('Content-Security-Policy')
        self.assertIn("default-src 'none'", policy)
        self.assertIn('connect-src http://' + self.server.address + '/scene/ blob:', policy)
        self.assertIn("worker-src 'none'", policy)
        same = {'Sec-Fetch-Site': 'same-origin'}
        self.assertEqual(self.request('/scene/map/harbor.js').status, 403)
        self.assertEqual(self.request('/scene/map/harbor.js', **same).status, 200)
        for name in ('map/app.js', 'map/../status', 'ascent/player.js', 'tower/tower.json', 'ascent/manifest.json'):
            self.assertEqual(self.request('/scene/' + name, **same).status, 404)

    def test_passage_worker_can_only_load_scene_resources(self):
        response = self.request('/voyage-worker.js')
        policy = response.getheader('Content-Security-Policy')
        self.assertIn("default-src 'none'", policy)
        self.assertIn("worker-src 'none'", policy)
        self.assertIn('connect-src http://' + self.server.address + '/scene/ blob:', policy)
        self.assertNotIn("'self'", policy)
        same = {'Sec-Fetch-Site': 'same-origin'}
        for path in ('/scene/features.json', '/scene/suit.js', '/scene/crew.glb'):
            self.assertEqual(self.request(path).status, 403)
            self.assertEqual(self.request(path, **{'Sec-Fetch-Site': 'cross-site'}).status, 403)
        for name in ('../status', 'flight.js', 'index.html', 'serve.py', 'suit.js?anything'):
            self.assertEqual(self.request('/scene/' + name, **same).status, 404)
        with patch.object(dashboard, 'ASCENT', ROOT):
            self.assertEqual(json.load(self.request('/scene/features.json', **same)), {})
            self.assertEqual(self.request('/scene/suit.js', **same).status, 404)

    def test_passage_pins_and_partial_features(self):
        provider = dashboard.jatt_passage
        for name, pin in provider.FILES.values():
            self.assertRegex(pin, r'^[a-f0-9]{64}$')
            self.assertFalse(Path(name).is_absolute())
        for missing, disabled in [('longwing.js', {'wing'}), ('nautilus.js', {'sub'}),
                                  ('helm.js', {'wing', 'sub', 'cabin'}), ('cabinet.js', {'vault'}),
                                  ('readings.json', {'workshop'})]:
            bad = provider.FILES[missing][1]
            with patch.object(provider, 'verified_bytes', lambda root, name, pin: None if pin == bad else b'ok'):
                flags = provider.capabilities(ROOT)
                self.assertEqual({k for k, v in flags.items() if not v}, disabled)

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

    def test_ide_choices_and_independent_launch_options(self):
        app = self.server.app
        snapshot = app.snapshot()
        self.assertEqual(snapshot["ideDefaults"], {"work": "vscode", "personal": "vscode-insiders"})
        self.assertEqual(snapshot["ides"], {"vscode": "VS Code", "vscode-insiders": "VS Code Insiders"})
        app.job = {}
        with patch.dict(dashboard.launch, main=Mock(return_value="mark-midas-12")), patch.object(app, "webtop") as desktop:
            for profile, ide in (("personal", "vscode"), ("work", "vscode-insiders")):
                for headless in (True, False):
                    data = dict(action="launch", profile=profile, ide=ide, runtime="podman", headless=headless, webtop=True)
                    self.assertTrue(dashboard.check_request(data))
                    app.perform(data)
                    cmd = ["launch", profile, "--runtime", "podman", "--ide", ide] + (["--headless"] if headless else [])
                    dashboard.launch["main"].assert_called_with(cmd, monitor=app.monitor)
                    desktop.assert_called_with((profile, "mark-midas-12"), dashboard.PROFILES[profile][0], started=True)
        for invalid in ("other", "", None, {}, [], "vscode --reset"):
            self.assertFalse(dashboard.check_request(dict(data, ide=invalid)))
        self.assertFalse(dashboard.check_request(dict(data, command="code")))

    def test_inventory_skips_a_missing_vm_even_when_devsy_keeps_the_workspace(self):
        app = self.server.app
        name = 'mark-demo-01'
        record = {'identity': {'uid': 'demo', 'machineId': 'synthetic-vm'}}
        cluster = dashboard.Cluster('test-config', 'test-context')
        stopped = json.dumps({'status': {'printableStatus': 'Stopped'}})
        with patch.object(dashboard, 'local_sky', return_value={}), \
                patch.object(dashboard, 'provider', return_value=cluster), \
                patch.object(dashboard, 'selected_image', side_effect=ValueError), \
                patch.object(dashboard, 'build_options', return_value=[]), \
                patch.object(app, 'restore') as restore, \
                patch.dict(dashboard.launch, verified=Mock(return_value=record),
                           workspaces=lambda context: [{'id': name}] if context == 'work' else []), \
                patch('jatt_images.run', side_effect=[stopped, OSError('offline'), '', stopped]) as lookup:
            app.inspect()
            self.assertEqual(app.snapshot()['machines'][0]['state'], 'Stopped')
            app.inspect()
            self.assertEqual(app.snapshot()['machines'][0]['state'], 'Unknown')
            app.inspect()
            self.assertIn('--ignore-not-found', lookup.call_args.args[0])
            status = json.load(self.request('/status'))
            self.assertEqual(status['machines'], [])
            self.assertEqual(status['errors'], [])
            app.inspect()
            self.assertEqual(app.snapshot()['machines'][0]['id'], name)
            with patch.dict(dashboard.launch, workspaces=Mock(side_effect=OSError('offline'))):
                app.inspect()
                self.assertCountEqual(app.snapshot()['errors'], dashboard.PROFILES)
            restore.assert_not_called()

    def test_inventory_replacement_drops_old_tasks_and_forwards(self):
        app = self.server.app
        name = "mark-demo-01"
        key = ("work", name)
        record = {"identity": {"uid": "demo", "machineId": "synthetic"}}
        cluster = Mock()
        cluster.get.return_value = {"status": {"printableStatus": "Running"}}
        with patch.object(dashboard, "local_sky", return_value={}), patch.object(dashboard, "Cluster"), \
                patch.object(dashboard, "provider", return_value=cluster), patch.object(dashboard, "selected_image"), \
                patch.object(dashboard, "build_options", return_value=[]), patch.object(app, "restore"), \
                patch.dict(dashboard.launch, verified=Mock(return_value=record),
                           workspaces=lambda context: [{"id": name}] if context == "work" else []):
            app.inspect()
            before = app.snapshot()["machines"][0]
            self.assertNotIn("synthetic", json.dumps(before))
            app.tasks[key] = {"diagnose": {"busy": False, "error": True}}
            proc = Mock(**{"poll.return_value": None})
            app.tunnels[(*key, "t3")] = (proc, 42001)
            record["identity"]["uid"] = "replacement"
            app.inspect()
            after = app.snapshot()["machines"][0]
            self.assertNotEqual(before["identity"], after["identity"])
            self.assertIsNone(after["t3"])
            self.assertEqual(after["tasks"], {})
            proc.terminate.assert_called_once()

    def test_workspace_links_require_a_user_click_and_the_same_live_forward(self):
        app = self.server.app
        record = {"identity": {"uid": "demo", "machineId": "synthetic"}}
        identity = dashboard.workspace_identity("work", record)
        self.assertNotEqual(identity, dashboard.workspace_identity("personal", record))
        machine = dict(id="mark-demo-01", profile="work", state="Running", identity=identity)
        app.inventory = {"machines": [machine]}
        headers = {"Sec-Fetch-Site": "same-origin", "Sec-Fetch-User": "?1"}
        with patch.dict(dashboard.launch, verified=Mock(return_value=record), workspaces=Mock()), \
                patch.object(dashboard, "listening", return_value=True) as probe:
            for service in ("t3", "webtop"):
                path = f"/connect/{identity}/{service}/42001"
                self.assertEqual(self.request(path).status, 403)
                self.assertEqual(self.request(path, **headers).status, 409)
                app.tunnels["work", machine["id"], service] = (Mock(**{"poll.return_value": None}), 42001)
                response = self.request(path, **headers)
                self.assertEqual(response.status, 303)
                self.assertEqual(response.getheader("Location"), "http://127.0.0.1:42001/")
                probe.return_value = False
                self.assertEqual(self.request(path, **headers).status, 409)
                probe.return_value = True
                dashboard.launch["verified"].return_value = {"identity": {"uid": "replacement"}}
                self.assertEqual(self.request(path, **headers).status, 409)
                dashboard.launch["verified"].return_value = record

    def test_replaced_machine_cannot_receive_editor_or_webtop_requests(self):
        app = self.server.app
        machine = dict(id="mark-demo-01", profile="work", state="Running", identity="a" * 64)
        app.inventory = {"machines": [machine]}
        with patch.dict(dashboard.launch, verified=Mock(return_value={"identity": {"uid": "new"}}),
                        operation=Mock(return_value=nullcontext()), workspaces=Mock()), patch.object(dashboard, "output") as cmd:
            for action in (dict(action="open-ide", ide="vscode"), dict(action="webtop")):
                data = dict(action, id=machine["id"], profile="work")
                self.assertEqual(app.submit(data, app.token), 409)
                self.assertEqual(app.submit(dict(data, identity="b" * 64), app.token), 409)
                with patch.object(threading, "Thread"):
                    data.update(identity=machine["identity"])
                    self.assertEqual(app.submit(data, app.token), 202)
                with self.assertRaises(ValueError):
                    app.perform(data)
                app.job = None
            cmd.assert_not_called()

    def test_open_ide_requires_running_machine_and_exact_action(self):
        app = self.server.app
        machine = dict(profile="work", id="mark-midas-12", state="Stopped")
        app.inventory["machines"] = [machine]
        target = dict(action="open-ide", profile="work", id=machine["id"])
        data = dict(target, ide="vscode-insiders")
        for invalid in (target, dict(data, ide=None), dict(data, ide="other"), dict(data, id="../other"),
                        dict(data, path="/tmp"), dict(data, command="code"), dict(data, headless=True)):
            self.assertEqual(app.submit(invalid, app.token), 400)
        self.assertEqual(app.submit(data, app.token), 409)
        machine["state"] = "Running"
        self.assertEqual(app.submit(dict(data, profile="personal"), app.token), 409)
        app.tasks["work", machine["id"]] = {"diagnose": {"busy": True}}
        self.assertEqual(app.submit(data, app.token), 409)
        app.tasks.clear()
        with patch.object(dashboard.threading, "Thread") as thread:
            self.assertEqual(app.submit(data, app.token), 202)
            self.assertEqual(app.submit(data, app.token), 409)
            thread.assert_called_once_with(target=app.execute, args=(data,), daemon=True)

    def test_open_ide_verifies_workspace_and_requests_the_selected_editor_by_id(self):
        app = self.server.app
        app.job = {"start": 0}
        name = "mark-midas-12"
        for profile, context, ide in (("personal", "default", "vscode"), ("work", "work", "vscode-insiders")):
            data = dict(action="open-ide", profile=profile, id=name, ide=ide)
            with patch.dict(dashboard.launch, operation=Mock(return_value=nullcontext()), verified=Mock(),
                            workspaces=Mock(return_value=[name])), patch.object(dashboard, "output") as probe, \
                    patch.object(dashboard.subprocess, "Popen") as spawn, patch.object(dashboard.threading, "Thread"):
                proc = spawn.return_value
                proc.stdout = ["[OK] up: ready"]
                proc.poll.return_value = None
                app.perform(data)
                dashboard.launch["operation"].assert_called_once_with(profile)
                dashboard.launch["workspaces"].assert_called_once_with(context)
                dashboard.launch["verified"].assert_called_once_with(profile, name, [name])
                probe.assert_called_once_with([*dashboard.workspace_ssh(context, name), "--command", "true"])
                self.assertIn("--no-start", probe.call_args.args[0])
                self.assertEqual(spawn.call_args.args[0], [
                    "devsy", "workspace", "up", name, "--ide", ide, "--ide-launch", "auto",
                    "--log-level", "info", "--log-format", "text", "--context", context, "--result-format", "plain"])
                self.assertIn(proc, app.sessions[profile, name])
                spawn.reset_mock()
                dashboard.launch["verified"].side_effect = ValueError("stale")
                with self.assertRaisesRegex(ValueError, "stale"):
                    app.perform(data)
                dashboard.launch["verified"].side_effect = None
                probe.side_effect = RuntimeError("workspace stopped")
                with self.assertRaisesRegex(RuntimeError, "workspace stopped"):
                    app.perform(data)
                spawn.assert_not_called()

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
