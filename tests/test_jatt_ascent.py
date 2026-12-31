import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
with patch.object(sys, "path", [str(ROOT / "scripts"), *sys.path]):
    import jatt_ascent as ascent
    import connect_ascent


class AscentTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.enterContext(patch.dict(os.environ, HOME=temp.name, JATT_ASCENT_ROOT=""))

    def test_only_complete_matching_roots_are_remembered(self):
        root = self.home / "new game"
        pins = {route: (name, hashlib.sha256(route.encode()).hexdigest())
                for route, (name, _) in ascent.ASCENT_FILES.items()}
        self.assertEqual(ascent.connect(), "missing")
        with patch.dict(ascent.ASCENT_FILES, pins):
            for route, (name, _) in pins.items():
                file = root / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text(route)
            self.assertEqual(ascent.connect(root), "ready")
            self.assertEqual(ascent.ascent_root(), root)
            self.assertEqual(ascent.preference().stat().st_mode & 0o777, 0o600)
            for route, (name, _) in pins.items():
                file = root / name
                file.write_text("modified")
                self.assertEqual(ascent.connect(), "incompatible", route)
                file.unlink()
                self.assertEqual(ascent.connect(root), "incompatible", route)
                file.write_text(route)
            self.assertEqual(ascent.connect(), "ready")
            self.assertEqual(ascent.connect(self.home), "incompatible")
            self.assertEqual(ascent.ascent_root(), root)
            with patch.dict(os.environ, JATT_ASCENT_ROOT=str(self.home / "override")):
                self.assertEqual(ascent.connect(), "missing")
            self.assertEqual(ascent.connect(), "ready")
        ascent.preference().write_text("invalid")
        self.assertEqual(ascent.ascent_root(), self.home / ".t3/projects/yorko-ascent")

    def test_t3_picker_verifies_before_saving_and_preserves_a_previous_choice(self):
        root = self.home / 'my game'
        root.mkdir()
        (root / 'fixture').write_bytes(b'game')
        pins = {'test': ('fixture', hashlib.sha256(b'game').hexdigest())}
        with patch.dict(ascent.ASCENT_FILES, pins, clear=True), patch('builtins.print'), \
                patch.object(connect_ascent.jatt_runtime, 'content_root', return_value=None), \
                patch.object(connect_ascent, 'choose', side_effect=[str(root), None, str(self.home)]):
            self.assertEqual(connect_ascent.main(), 0)
            self.assertEqual(ascent.ascent_root(), root)
            before = ascent.preference().read_bytes()
            self.assertEqual(connect_ascent.main(), 0)
            self.assertEqual(connect_ascent.main(), 1)
            self.assertEqual(ascent.preference().read_bytes(), before)

    def test_packaged_extension_uses_dashboard_policy_without_t3(self):
        subprocess.run([sys.executable, ROOT / ".devcontainer/scripts/stage-work-jatt-extension.py"], check=True)
        with ZipFile(self.home / ".cache/work-jatt/work-jatt.vsix") as archive:
            helper = archive.extract("extension/jatt_ascent.py", self.home)
        self.assertEqual(Path(helper).read_bytes(), Path(ascent.__file__).read_bytes())
        result = subprocess.check_output([sys.executable, "-I", helper], text=True)
        self.assertIn('"missing"', result)
        self.assertNotIn(str(self.home), result)
