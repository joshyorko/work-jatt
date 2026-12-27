import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
with patch.object(sys, "path", [str(ROOT / "scripts"), *sys.path]):
    import jatt_images as images


class BakeTests(unittest.TestCase):
    def setUp(self):
        self.cluster = images.Cluster("config", "test")
        self.pin = {"name": "baked", "uid": "uid", "sha512": "a" * 128}
        self.image = {
            "metadata": {"uid": "uid"},
            "spec": {"sourceType": "export-from-volume", "targetStorageClassName": "longhorn-1"},
            "status": {"progress": 100, "storageClassName": "lh-uid",
                       "conditions": [{"type": "Imported", "status": "True"}]},
        }
        self.sc = {"provisioner": "driver.longhorn.io",
                   "parameters": {"numberOfReplicas": "1", "backingImage": "vmi-uid"}}
        self.bi = {"status": {"checksum": self.pin["sha512"], "diskFileStatusMap": {"node": {"state": "ready"}}}}
        self.cluster.get = Mock(side_effect=[self.image, self.sc, self.bi])

    def test_verified_backing(self):
        self.assertEqual(self.cluster.image(self.pin), "lh-uid")

    def test_replaced_image_rejected(self):
        self.image["metadata"]["uid"] = "different"
        with self.assertRaises(RuntimeError):
            self.cluster.image(self.pin)

    def test_missing_or_degraded_backing_rejected(self):
        self.bi["status"]["diskFileStatusMap"]["node"]["state"] = "failed"
        with self.assertRaises(RuntimeError):
            self.cluster.image(self.pin)

    def test_wrong_checksum_rejected(self):
        self.bi["status"]["checksum"] = "b" * 128
        with self.assertRaises(RuntimeError):
            self.cluster.image(self.pin)

    def test_wrong_replica_count_rejected(self):
        self.sc["parameters"]["numberOfReplicas"] = "3"
        with self.assertRaises(RuntimeError):
            self.cluster.image(self.pin)

    def test_no_deletion_on_ownership_change(self):
        self.image["metadata"]["labels"] = {"app.kubernetes.io/managed-by": "harvester-image-baker"}
        with patch.object(images, "run") as command, self.assertRaises(RuntimeError):
            self.cluster.remove("vm", "test", "old-uid", "/api/test")
        command.assert_not_called()

    def test_delete_uses_uid_precondition(self):
        self.image["metadata"]["labels"] = {"app.kubernetes.io/managed-by": "harvester-image-baker"}
        with patch.object(images, "run") as command:
            self.cluster.remove("vm", "test", "uid", "/api/test")
        self.assertEqual(json.loads(command.call_args_list[0].kwargs["data"])["preconditions"], {"uid": "uid"})

    def test_cleanup_handles_operator_deletion_without_reissuing_it(self):
        self.cluster.get.side_effect = [None, {"metadata": {
            "uid": "disk", "deletionTimestamp": "now",
            "labels": {"app.kubernetes.io/managed-by": "harvester-image-baker"}}}]
        with patch.object(images, "run") as command:
            self.cluster.remove("vm", "test", "uid", "/api/test")
            self.cluster.remove("pvc", "test-rootdisk", "disk", "/api/test")
        command.assert_called_once()
        self.assertIn("wait", command.call_args.args[0])

    def test_one_entrypoint_both_targets(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(images.os.environ, XDG_STATE_HOME=tmp), patch.object(
            images, "build", side_effect=[{"name": "rocky"}, {"name": "ubuntu"}]
        ) as build, patch.object(sys, "argv", ["bake"]):
            with self.assertRaisesRegex(ValueError, "Prebuild"):
                images.selected_image("rocky")
            images.main()
            self.assertEqual(images.selected_image("rocky")["name"], "rocky")
            self.assertEqual(images.selected_image("ubuntu")["name"], "ubuntu")
            images.activate({"rocky": {"name": "new"}})
            self.assertEqual(images.selected_image("ubuntu")["name"], "ubuntu")
        self.assertEqual([call.args[1] for call in build.call_args_list], ["rocky", "ubuntu"])

    def test_failed_batch_keeps_previous_pair(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(images.os.environ, XDG_STATE_HOME=tmp), patch.object(
            images, "build", side_effect=[{"name": "new"}, RuntimeError("failed")]
        ), patch.object(sys, "argv", ["bake"]):
            images.activate({"rocky": {"name": "old"}})
            with self.assertRaisesRegex(RuntimeError, "failed"):
                images.main()
            self.assertEqual(images.selected_image("rocky")["name"], "old")

    def test_discovery_separates_unverified_base_from_available_recipe(self):
        cluster = Mock()
        cluster.image.side_effect = [RuntimeError("private details"), "ready"]
        options = images.build_options(cluster)
        self.assertEqual([r["id"] for r in options], ["rocky", "ubuntu"])
        self.assertTrue(options[0]["reason"])
        self.assertNotIn("private details", options[0]["reason"])
        self.assertFalse(options[1]["reason"])

    def test_each_single_build_preserves_other_image(self):
        for target, other in (("rocky", "ubuntu"), ("ubuntu", "rocky")):
            with tempfile.TemporaryDirectory() as tmp, patch.dict(images.os.environ, XDG_STATE_HOME=tmp), patch.object(
                images, "build", return_value={"name": "new"}
            ) as build, patch.object(sys, "argv", ["bake", target]):
                images.activate({other: {"name": "existing"}})
                images.main()
                build.assert_called_once()
                self.assertEqual(build.call_args.args[1], target)
                self.assertEqual(images.selected_image(target)["name"], "new")
                self.assertEqual(images.selected_image(other)["name"], "existing")

    def test_instance_config_only_installs_managed_key(self):
        config = (images.INPUTS / "instance.yaml").read_text()
        self.assertEqual(config.count("{{HARVESTER_SSH_PUBLIC_KEY}}"), 1)
        for field in ("runcmd:", "packages:", "bootcmd:", "write_files:", "ssh-ed25519"):
            self.assertNotIn(field, config)
