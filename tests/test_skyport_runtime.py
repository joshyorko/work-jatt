import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
with patch.object(sys, 'path', [str(SCRIPTS), *sys.path]):
    import jatt_runtime as packs


class RuntimeTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.base = self.root / 'test'
        self.base.mkdir()

    def manifest(self, name='player.js', size=4):
        digest = hashlib.sha256(b'test').hexdigest()
        data = json.dumps(dict(version=1, entry='player.js', files=[
            dict(name=name, bytes=size, sha256=digest)])).encode()
        (self.base / 'manifest.json').write_bytes(data)
        return patch.object(packs, 'PLAYERS', {'test': hashlib.sha256(data).hexdigest()})

    def test_local_files_are_not_the_trust_root(self):
        (self.base / 'player.js').write_bytes(b'test')
        with self.manifest():
            files, info = packs.resolve(self.root)
            self.assertIn('player', info)
            self.assertEqual(packs.resource('ascent/player.js', files, None), (b'test', 'text/javascript'))
            self.assertIsNone(packs.resource('ascent/manifest.json', files, None))
            (self.base / 'player.js').write_bytes(b'edit')
            self.assertIsNone(packs.resource('ascent/player.js', files, None))
            self.assertEqual(packs.resolve(self.root), ({}, {}))
            (self.base / 'player.js').write_bytes(b'test')
            (self.base / 'manifest.json').write_bytes(b'{}')
            self.assertEqual(packs.resolve(self.root), ({}, {}))

    def test_paths_size_and_scope(self):
        (self.root / 'player.js').write_bytes(b'test')
        (self.base / 'player.js').write_bytes(b'test')
        with self.manifest('../player.js'):
            self.assertEqual(packs.resolve(self.root), ({}, {}))
        with self.manifest(size=3):
            self.assertEqual(packs.resolve(self.root), ({}, {}))
        self.assertEqual(packs.resolve(None), ({}, {}))
        for path in ('map/../app.js', 'map/app.js', 'map/index.html', 'map/wardens.js', 'ascent/../status'):
            self.assertIsNone(packs.resource(path, {}, SCRIPTS / 'dashboard'))
        for name in packs.HOST_FILES:
            source, mime = packs.resource('map/' + name, {}, SCRIPTS / 'dashboard')
            self.assertTrue(source)
            if mime == 'text/javascript':
                self.assertNotIn(b'./three.module.min.js', source)

    def test_tower_requires_both_models_and_serves_only_reviewed_files(self):
        tower = self.root / 'tower' / '3.0.0'
        tower.mkdir(parents=True)
        files = {}
        for name in ('tower_near.glb', 'tower_far.glb', 'preview.png'):
            data = name.encode()
            (tower / name).write_bytes(data)
            files[name] = dict(bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        manifest = json.dumps(dict(files=files)).encode()
        (tower / 'tower.json').write_bytes(manifest)
        with patch.object(packs, 'TOWERS', {'3.0.0': hashlib.sha256(manifest).hexdigest()}):
            assets, info = packs.resolve(self.root)
            self.assertEqual(info, {'tower': '3.0.0'})
            self.assertEqual(set(assets), {'tower/tower.json', 'tower/tower_near.glb', 'tower/tower_far.glb'})
            (tower / 'tower_far.glb').unlink()
            self.assertEqual(packs.resolve(self.root), ({}, {}))
