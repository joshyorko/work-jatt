"""Serve the dashboard with synthetic inventory and log every attempted action."""
import hashlib
import json
import os
from pathlib import Path
import sys
import threading

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import jatt_dashboard as dashboard


class Demo:
    lock = threading.Condition()
    revision = 1

    def snapshot(self):
        return dict(instance='demo', revision=self.revision, token='demo', images={},
                    ides=dashboard.IDES, ideDefaults=dashboard.launch['DEFAULT_IDE'],
                    sky=dict(account='pilot', name='Pilot', city='Yorko Bay', time='12:00', height=35),
                    machines=[dict(profile=profile, id='mark-demo-01', identity=hashlib.sha256(profile.encode()).hexdigest(),
                                   state='Running', runtime='docker', t3=42001, port=42002,
                                   tasks={'diagnose': {'error': True, 'message': 'Demo task failed'}})
                              for profile in ('work', 'personal')])


class DemoHandler(dashboard.Handler):
    def do_GET(self):
        if self.allowed() and self.path.startswith('/connect/'):
            if self.headers.get('Sec-Fetch-Site') != 'same-origin' or self.headers.get('Sec-Fetch-User') != '?1':
                return self.reply(403)
            service = self.path.split('/')[-2]
            print(json.dumps({'open': service}), flush=True)
            return self.reply(200, f'Simulated {service}'.encode(), 'text/plain')
        super().do_GET()

    def do_POST(self):
        if not self.allowed() or self.path != '/action':
            return self.reply(403)
        data = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        print(json.dumps(data), flush=True)
        self.reply(200, b'{}')


class Empty(Demo):
    def snapshot(self):
        return dict(super().snapshot(), machines=[], localOnly=True, skyportFirst=True)


if __name__ == '__main__':
    with dashboard.ThreadingHTTPServer((dashboard.HOST, 0), DemoHandler) as server:
        server.address = f'{dashboard.HOST}:{server.server_port}'
        if os.environ.get('JATT_TEST_CIVILIAN'):
            dashboard.ASCENT = dashboard.ROOT / 'missing-test-content'
        if not os.environ.get('JATT_TEST_CONNECTED') and 'JATT_SKYPORT_CONTENT' not in os.environ:
            dashboard.CONTENT = None
        server.app = Empty() if os.environ.get('JATT_TEST_EMPTY') else Demo()
        print(f'http://{server.address}', flush=True)
        server.serve_forever()
