"""Read-only, pinned optional scene modules. No game entry point or services."""
from jatt_ascent import ASCENT_FILES, verified_bytes


# Module ids are also the relative imports in the supplied renderer. A pin is
# for the original bytes, before the loopback import map is applied.
PINS = dict(line.split() for line in """
suit 1d6030fbb17e977f0498d8ce823c7bf4babc1c775c8dc533d03615eb26b2cadc
coupler 2478b87160367308e2a10912683d94a2e653ace47ecfc6e60d9c3273b8f3352c
motion 23fceb395edc74025662e3ff398823cc5ae03d7ad7fb2520ee6424d83e1d3431
systems 7434d2f7813cd406878a649a0354a90fe701f3aadb8653e4bceb76260b86fa03
breath 81da071743250097ff749c54c4baa3d5f361d100c83aa7678efca8756f0773f7
workbench 83aaf78a540b70515c897c8a368e51d20524b5eb104e21ae009e3ca800459af1
fabrication 3c900ca6811cf8845e6381a29ddf6e07f987bf6d7975cba91074dc4d6285fded
mechanics da85bb52a8ccfa16960dad0b661400a3efd3be6fd9664ed7e59bae5e74acde28
linkage 087479f6c87fffc1bdbd88aef2c9716afdf8c2447ee94f56a3ff10366817a251
fieldwork 6ee57993c159ad8cd8ffe0e6092a7a803043cd01fc8e2c7a46dfbebae96e6205
notebook 30d61e04088c8441e4e96a5b2e49fd2fb768e38d96961573ec2b0248e707dc87
inventory d2f7bc2fb782453b01a9f12cb659d2f2393b38c352bc6cb6e4970cae7cb40a58
coasting db0a1334cdd656d0cfe4fb371fea9af941f040e75f2e3d7b67e56a8e83e2d9d0
vest bd4c1789c775a1b0514ddb805b3164cf1eeaf7365fc3defffae8291e2c2c0141
forms 17be99fb260cfb5ec6fe7946a923a19735f8901e409cb93d34fcf5c0a99debe5
tailor adb5e51531d90aeb5cc42232e919bc258bb7760936f779190982190273a6e755
materials 245d7a9e9d9cbc6b5556a30fed36c5c470bb5a287b0f9e021b2e822db0c7eaee
reactor 8187dd6ac0ededd10ff9ebe8c508e3816bb13fbc57f72885a7e1342325765955
anatomy fc79cc346c8c0dacf755725c0ffa4a0425506beba441c124c9800206a7d36751
pressure 9a957575d0aedca3ee478fcd50f6df0cde36e4659bba6141f450549271038be6
ship f916f62f5fbc91086e4490d45c69b3fba6899ec45b54af29190816eb6bc3b48d
field 1c2ebf1bfa0994c780f79ababb7fcf41fc5deb9ab1282e25f8c10cc960c353e3
constellation 6478a1303d5d42aaac20721298a04b801c4127d1c9d13d3e91b298abcf41d7e3
longwing e5603e1c15724cc055d7ca23ed8c095aa55d2766cb079a48fa3d4e8193df6402
nautilus 2000f996eee2d9e35538baeeb694a3f76287b34747c55afc5cfd0c107cfd4fe6
strata 9031a0d27cff41e37e024741d645f7042427db1eaf7d8b2b71b4a187f144f564
cabinet 22a1ef62feddd0118fb152b0c350293319e25a33e172441b5342f9cf643ab9df
alloy 753031f419e586fa4799eff1532ae0d5903bb246f9e597b1bdc2b2216b229faf
sculpture d6e1a3517f43f3ef5b556b9facb80209bf55e76bdd5ed983781ee29cec2d502d
glasswing 45ee0d48836bde396ac2835b854cedb7eeedd876bbcc573dbcbeba7c91b28237
encounter afc1cfa66af4e854d85fd9bd25e89c9bd336009a815ffa0c955f43ad44fb7957
atelier 266a4bc6bc69babf6449c7955ee7dfa9f78360df8eed49dbb880cf28ed7cb199
case ba32380770713b0a71813c7e2a237a234a5c1f1b542ac79215c53d4169011bd6
shoal 8db80d49b49dd534a05286e6392c5eae60d2f093cf4efe1d8341bcdbb619c41d
helm 868e6340a7e7a8cc802586ec37d2cfbf2f3c7d1c95fd73fafc8dffc0e448ed97
""".strip().splitlines())

FILES = {name + '.js': (f'passage/{name}.js', pin) for name, pin in PINS.items()}
FILES.update({
    'flight.glb': ('passage/supplied/flight.glb', ASCENT_FILES['/ascent/flight.glb'][1]),
    'mark42.glb': ('passage/supplied/mark42.glb', ASCENT_FILES['/ascent/Mark42.glb'][1]),
    'crew.glb': ('passage/supplied/crew.glb', '8bd24a790d3a6f965cd2aa1b1d0ad28a754396b627cbaa3fe1de9eef7d9501b0'),
    'readings.json': ('passage/supplied/lab/readings.json', '81801c57ba40fdba52b49709ed2ebf8c120af78519a12d18c3eb84e581401f3a'),
    'loaders/GLTFLoader.js': ASCENT_FILES['/ascent/loaders/GLTFLoader.js'],
    'utils/BufferGeometryUtils.js': ASCENT_FILES['/ascent/utils/BufferGeometryUtils.js'],
    'geometries/RoundedBoxGeometry.js': ('node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js',
                                        'c1b7c9bd2cddff2e3f3a0723f618a3d364a47450e3d25771d21faed88410bec8'),
})


MOTION_REVISION = {
    'suit.js': 'd9638b92775f6cee77f4f06f6b0ecaaf7857a5ac612c8e79efd38529d8fa0560',
    'motion.js': 'd9fd762d0b418aa766c487f523d7532d5e46a001aa4a7a05592dcca6cd761064',
    'performance.js': '858df544e81b8d8a61b1d4b575548b9244fd71c3f46a5d19ee785eadbb48cdaa',
}


def verified(root, name):
    if name in MOTION_REVISION:
        # The calibrated pilot, solver and controller form a single revision.
        if all(verified_bytes(root, 'passage/' + k, v) is not None for k, v in MOTION_REVISION.items()):
            return verified_bytes(root, 'passage/' + name, MOTION_REVISION[name])
    return verified_bytes(root, *FILES[name]) if name in FILES else None


def capabilities(root):
    def complete(names):
        return all(verified(root, name) is not None for name in sorted(names))

    hull = {n + '.js' for n in 'ship field constellation strata'.split()}
    vault = {n + '.js' for n in 'cabinet alloy sculpture glasswing encounter atelier case shoal'.split()}
    extras = hull | vault | {'helm.js', 'readings.json', 'longwing.js', 'nautilus.js'}
    if not complete(FILES.keys() - extras):
        return {}
    shell = complete(hull)
    cabin = shell and complete(['helm.js'])
    return dict(suit=True, vault=shell and complete(vault), cabin=cabin,
                wing=cabin and complete(['longwing.js']), sub=cabin and complete(['nautilus.js']),
                workshop=complete(['readings.json']))


def resource(root, name):
    data = verified(root, name)
    if data is None:
        return None
    if name.endswith('.js'):
        data = data.replace(b"from 'three'", b"from '/scene/three.module.min.js'")
        data = data.replace(b"from 'three/addons/", b"from '/scene/")
        if name == 'motion.js':
            data += b'\nexport {cabin};'
        if name == 'suit.js':
            for model in (b'flight.glb', b'crew.glb', b'mark42.glb'):
                data = data.replace(b"'/" + model + b"'", b"'/scene/" + model + b"'")
        if name == 'ship.js':
            # The shared hull constructor imports both sequences eagerly. An
            # absent sequence must never run or prevent using the other hull.
            for part in ('longwing', 'nautilus'):
                if verified_bytes(root, *FILES[part + '.js']) is None:
                    original = f"import {{{part}}} from './{part}.js'"
                    guard = f"const {part}=()=>phase=>{{if(phase>0)throw Error('Unavailable hull')}}"
                    data = data.replace(original.encode(), guard.encode())
        return data, 'text/javascript'
    return data, 'application/json' if name.endswith('.json') else 'model/gltf-binary'
