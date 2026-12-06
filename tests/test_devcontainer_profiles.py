import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
PROFILES = (
    ROOT / ".devcontainer/devcontainer.json",
    ROOT / ".devcontainer/webtop/devcontainer.json",
)


class DevcontainerProfileTests(unittest.TestCase):
    def test_compose_profiles_use_compose_managed_workspace_mount(self):
        for profile in PROFILES:
            with self.subTest(profile=profile):
                config = json.loads(profile.read_text())
                self.assertEqual(config["workspaceFolder"], "/workspaces/work-jatt")
                self.assertEqual(config.get("workspaceMount"), "")


if __name__ == "__main__":
    unittest.main()
