"""Run actual T3 lifecycle commands on a disposable port and synthetic Git remote."""
import http.client
import json
import os
from pathlib import Path
import selectors
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class DashboardControls(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.scripts = self.root / "scripts"
        self.scripts.mkdir()
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            self.port = sock.getsockname()[1]
        for file in ("jatt_dashboard.py", "jatt-devsy.py", "jatt_images.py", "jatt_ascent.py", "jatt_passage.py", "jatt_runtime.py"):
            shutil.copyfile(ROOT / "scripts" / file, self.scripts / file)
        self.entry = self.scripts / "jatt_dashboard.py"
        source = self.entry.read_text().replace("PORT = 18763", f"PORT = {self.port}")
        self.assertIn("    main()\n", source)
        self.entry.write_text(source.replace("    main()\n", """    Dashboard.watch = lambda self: None
    main()
"""))
        self.env = dict(PATH=os.environ["PATH"], HOME=str(self.root), GIT_CONFIG_NOSYSTEM="1",
                        GIT_CONFIG_GLOBAL=os.devnull, GIT_AUTHOR_NAME="test", GIT_COMMITTER_NAME="test",
                        GIT_AUTHOR_EMAIL="test@example.org", GIT_COMMITTER_EMAIL="test@example.org")
        self.command = [sys.executable, "-B", str(self.entry)]

    def run_command(self, *args, success=True):
        proc = subprocess.run(args, cwd=self.root, env=self.env, capture_output=True, text=True, timeout=10)
        self.assertEqual(proc.returncode == 0, success, proc.stderr)
        return proc.stdout.strip() if success else proc.stderr

    def start(self, *args):
        proc = subprocess.Popen([*self.command, *args], cwd=self.root, env=self.env,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        def cleanup():
            if proc.poll() is None:
                proc.terminate()
            proc.communicate(timeout=5)
        self.addCleanup(cleanup)
        with selectors.DefaultSelector() as ready:
            ready.register(proc.stdout, selectors.EVENT_READ)
            output = b""
            while b"JATT at http://" not in output:
                self.assertTrue(ready.select(8), output)
                chunk = os.read(proc.stdout.fileno(), 4096)
                self.assertTrue(chunk, output)
                output += chunk
        return proc

    def instance(self):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            conn.request("GET", "/status")
            return json.load(conn.getresponse())["instance"]
        finally:
            conn.close()

    def test_start_reuse_restart_and_stop(self):
        old = self.start()
        first = self.instance()
        self.assertIn("already running", self.run_command(*self.command))
        self.assertEqual(first, self.instance())
        new = self.start("restart")
        self.assertEqual(old.wait(timeout=3), 0)
        self.assertNotEqual(first, self.instance())
        self.run_command(*self.command, "stop")
        self.assertEqual(new.wait(timeout=3), 0)
        self.assertIn("already stopped", self.run_command(*self.command, "stop"))

    def test_foreign_listener_is_never_stopped(self):
        with socket.create_server(("127.0.0.1", self.port)) as other:
            for action in ("restart", "stop"):
                self.assertIn("Another checkout", self.run_command(*self.command, action, success=False))
                self.assertTrue(other.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN))

    def test_update_fast_forwards_only_clean_main(self):
        def git(*args):
            return self.run_command("git", *args)
        git("init", "-b", "main")
        git("add", "scripts")
        git("commit", "-m", "base")
        git("switch", "-c", "next")
        self.entry.write_text(self.entry.read_text().replace("JATT at http://", "Updated JATT at http://"))
        git("commit", "-am", "new")
        target = git("rev-parse", "HEAD")
        proc = self.start()
        first = self.instance()
        self.assertIn("clean main", self.run_command(*self.command, "update", success=False))
        git("switch", "main")
        dirty = self.root / "untracked"
        dirty.touch()
        self.assertIn("clean main", self.run_command(*self.command, "update", success=False))
        dirty.unlink()
        self.assertEqual(first, self.instance())
        git("remote", "add", "origin", str(self.root / ".git" / "upstream.git"))
        git("clone", "--bare", ".", ".git/upstream.git")
        git("--git-dir=.git/upstream.git", "update-ref", "refs/heads/main", target)
        updated = self.start("update")
        self.assertEqual(proc.wait(timeout=3), 0)
        self.assertEqual(git("rev-parse", "HEAD"), target)
        self.assertNotEqual(self.instance(), first)
        self.entry.write_text(self.entry.read_text() + "\n")
        git("commit", "-am", "local only")
        self.assertIn("outside origin/main", self.run_command(*self.command, "update", success=False))
        self.run_command(*self.command, "stop")
        self.assertEqual(updated.wait(timeout=3), 0)
