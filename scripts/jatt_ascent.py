"""Local asset policy shared by the dashboard and the Work JATT extension."""
import hashlib
import json
import os
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile


ASCENT_FILES = {
    "/ascent/physics.js": ("flight.js", "0eaa566c5ce7ef9e4d2d0efa86b3cb0adf8c95d8ae2757d9f1348a838f25e6ba"),
    "/ascent/propulsion.js": ("propulsion.js", "c44f30926490746ed6b4df632b62790a944019d25ac98edf03af134c5b3f6ee7"),
    "/ascent/emitter.js": ("emitter.js", "ca89fe0a08bbf72248b0c9b351235e99369778394a5f810a4c86f46a5d9b3d04"),
    "/ascent/shell.js": ("shell.js", "51e5dc62e4b30836bcb273319781da7f3c99bd759ed53fd92d51e0083ed99ba2"),
    "/ascent/Mark42.glb": ("private-flight/input/Mark42.glb", "63ea9e2b97b75ca9f465632bf2258b256c90bec520d6ddd27e541aaafa8984ab"),
    "/ascent/flight.glb": ("private-flight/input/flight.glb", "0920c6559e19c3b65b73d162456eefc39cf8f91ba4d19d66c6cd54d6f75de9ac"),
    "/ascent/assembly.js": ("private-flight/assembly.js", "bbaf09e986cadd38e639be89958a16f2d4d55f180886cc2249db987bbb3e33ff"),
    "/ascent/arsenal.js": ("private-flight/arsenal.js", "c15600e634b538ef66648132d326bc9bc158e8951b780e2dada78bca46653a09"),
    "/ascent/performance.js": ("private-flight/v4/performance.js", "87824c557ba1a9ac682b0a6eb0ee179564ac96024ff8bb7c36e75ee762b97553"),
    "/ascent/mocap.js": ("private-flight/v4/mocap.js", "3eb871e8355f6c203ac7cf12e19c17054529644bed8f14470d683f7d0b6ccc25"),
    "/ascent/hero-light.js": ("hero-light.js", "33c57862ec6b25ea9e8beeccd22c247fb31cba96aeb8dbdb89451b29b0ed6c67"),
    "/ascent/loaders/GLTFLoader.js": ("node_modules/three/examples/jsm/loaders/GLTFLoader.js", "67ac5551fdafa6e349bd80c8f8e5e39c136d6b2fb1ad647db9abb21dc86f9e4a"),
    "/ascent/utils/BufferGeometryUtils.js": ("node_modules/three/examples/jsm/utils/BufferGeometryUtils.js", "fda7e946b8e0b5ab39b779206589e7a1079a22eb24efb89d7223e03fdfb1f751"),
}


def preference():
    return Path.home() / ".local/state/work-jatt/ascent-root.json"


def ascent_root():
    override = os.environ.get("JATT_ASCENT_ROOT")
    if override:
        return Path(override)
    try:
        saved = json.loads(preference().read_text(encoding="utf-8"))
        if isinstance(saved, str) and "\0" not in saved and Path(saved).is_absolute():
            return Path(saved)
    except (OSError, ValueError):
        pass
    return Path.home() / ".t3/projects/yorko-ascent"


def verified_bytes(root, name, expected):
    file = root / name
    try:
        if not file.is_file():
            return None
        data = file.read_bytes()
    except OSError:
        return None
    return data if hashlib.sha256(data).hexdigest() == expected else None


def connect(folder=None):
    root = Path(folder) if folder else ascent_root()
    if not root.is_dir():
        return "missing"
    if not all(verified_bytes(root, *item) is not None for item in ASCENT_FILES.values()):
        return "incompatible"
    if folder:
        target = preference()
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with NamedTemporaryFile(dir=target.parent, mode="w", delete=False) as staged:
            json.dump(str(root.resolve()), staged)
        Path(staged.name).replace(target)
    return "ready"


if __name__ == "__main__":
    print(json.dumps({"status": connect(*sys.argv[1:]), "override": bool(os.environ.get("JATT_ASCENT_ROOT"))}))
