"""Read-only scene packs. An installed manifest is data, never a trust root."""
import json
import os
from pathlib import Path
import re

from jatt_ascent import verified_bytes


# Pin reviewed manifests here. A folder picker or local manifest cannot
# authorize additional code. Every request also checks the original bytes.
PLAYERS = {
    'runtime-debug-v1': 'd56f80b57bc5234b36d699ba517ff2fafed931ac5652fe933d8e7c679cbf4f29',
    'runtime-v1': 'f0031a1aaaf6aeb60a9a4c7776c1a8f2add784b289c7d10ce52fcd50bfd956fb',
}
TOWERS = {
    '3.0.0': '0cad825c4e8b83e5bc1dd1550d3d74236e604c796ffb8a39a3adc1c462e9ba76',
    '2.0.0': 'ef0ac3ed38449c3c7b158abadaff941ccad08ab0a2708faf2f3ecb3df6ceecc0',
}
TOWER_FILES = {'tower_near.glb', 'tower_far.glb'}
HOST_FILES = {'waterfront.js', 'harbor.js', 'stations.js', 'tower.js', 'pilot-map.js', 'debug-state.js',
              'sunset.webp', 'asphalt.webp', 'coast.webp', 'west-interior.js', 'west-landing.js'}


def content_root(checkout):
    try:
        value = os.environ.get('JATT_SKYPORT_CONTENT')
        if value is None:
            value = (checkout / '.git' / 'jatt-skyport-content').read_text().strip()
        if value and '\0' not in value and Path(value).is_absolute():
            return Path(value)
    except (ValueError, OSError):
        pass
    return None


def resolve(root):
    assets, info = {}, {}
    if not root:
        return assets, info
    for version, digest in PLAYERS.items():
        base = root / version
        raw = verified_bytes(base, 'manifest.json', digest)
        if raw is None:
            continue
        manifest = json.loads(raw)
        if manifest['version'] != 1 or manifest['entry'] != 'player.js':
            continue
        files = {row['name']: row['sha256'] for row in manifest['files']}
        if not all(re.fullmatch(r'[a-zA-Z0-9_.-]+\.(js|glb|bin|json)', n) for n in files):
            continue
        if all((data := verified_bytes(base, row['name'], row['sha256'])) is not None
               and len(data) == row['bytes'] for row in manifest['files']):
            info['player'] = digest[:12]
            assets.update({'ascent/'+n: (base, n, pin) for n, pin in files.items()})
            break
    for version, digest in TOWERS.items():
        base = root / 'tower' / version
        raw = verified_bytes(base, 'tower.json', digest)
        if raw is None:
            continue
        files = json.loads(raw)['files']
        names = TOWER_FILES | {'colliders.json'} if version == '2.0.0' else TOWER_FILES
        pins = {n: files[n]['sha256'] for n in names}
        if all((data := verified_bytes(base, n, pin)) is not None
               and len(data) == files[n].get('bytes', len(data)) for n, pin in pins.items()):
            info['tower'] = version
            assets['tower/tower.json'] = (base, 'tower.json', digest)
            assets.update({'tower/'+n: (base, n, pin) for n, pin in pins.items()})
            break
    return assets, info


def resource(name, assets, dashboard):
    if name.startswith('map/') and name[4:] in HOST_FILES:
        data = (dashboard / name[4:]).read_bytes()
        if name.endswith('.js'):
            data = data.replace(b'./three.module.min.js', b'/scene/ascent/three.module.js')
    elif name in assets:
        data = verified_bytes(*assets[name])
        if data is None:
            return None
    else:
        return None
    mime = {'.js':'text/javascript', '.json':'application/json', '.webp':'image/webp', '.glb':'model/gltf-binary'}
    return data, mime.get(Path(name).suffix, 'application/octet-stream')
