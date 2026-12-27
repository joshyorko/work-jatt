#!/usr/bin/env python3
"""Build selected JATT Harvester images sequentially from pinned clean imports."""
import argparse
import fcntl
from datetime import datetime, timezone
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import tempfile
import time

HERE = Path(__file__).resolve().parent
INPUTS = HERE / "images"
SC = "longhorn-1"
NS = "default"
IMAGES = "virtualmachineimages.harvesterhci.io"
LONGHORN = "longhorn-system"
DEFAULT_CONFIG = "~/.kube/harvester-arc-reactor-rancher.yaml"
DEFAULT_CONTEXT = "arc-reactor"

# Registry order is the build order. Each recipe needs a matching base pin
# and provisioning script. Only registered recipes can run from the dashboard.
RECIPES = {
    "rocky": {"title": "Rocky 10.2 · Podman", "prefix": "rocky-10-2-podman"},
    "ubuntu": {"title": "Ubuntu · Docker", "prefix": "stonking-docker"},
}
CONTAINERS = {
    "personal": "ghcr.io/joshyorko/work-jatt-prebuild",
    "work": "ghcr.io/jyorko/work-jatt-prebuild",
    "webtop": "ghcr.io/joshyorko/webtop-os",
}


def build_options(cluster):
    """Check the builder's actual inputs without starting a VM."""
    bases = json.loads((INPUTS / "bases.json").read_text())
    try:
        cache_inputs()
        cache_error = ""
    except (OSError, ValueError, RuntimeError):
        cache_error = "Missing or invalid GHCR image pins or cache script"
    options = []
    for name, recipe in RECIPES.items():
        reason = cache_error
        if name not in bases or not (INPUTS / f"{name}.sh").is_file():
            reason = "Missing recipe or base pin"
        elif not reason:
            try:
                cluster.image(bases[name])
            except (OSError, KeyError, ValueError, RuntimeError, subprocess.SubprocessError):
                reason = "Cannot verify the base image or its storage"
        options.append({"id": name, "title": recipe["title"], "reason": reason})
    return options


def image_state():
    return Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "jatt-devsy/images"


def activate(records):
    state = image_state()
    state.mkdir(mode=0o700, parents=True, exist_ok=True)
    current = state / "current.json"
    with (state / "selection.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        pins = json.loads(current.read_text()) if current.exists() else {}
        pins.update(records)
        with tempfile.NamedTemporaryFile("w", dir=state, delete=False) as new:
            json.dump(pins, new, indent=2)
            new.write("\n")
        Path(new.name).replace(current)
    print(f"Launch JATT now uses the selections in {current}")


def selected_image(target):
    path = image_state() / "current.json"
    pins = json.loads(path.read_text()) if path.exists() else {}
    if target not in pins:
        raise ValueError(f"No {target} image selected. Prebuild {target} in JATT first.")
    return pins[target]


def load_baker():
    source = HERE.parent / ".vscode/bake-harvester-image.py"
    spec = importlib.util.spec_from_file_location("harvester_baker", source)
    baker = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = baker
    spec.loader.exec_module(baker)
    return baker


def run(command, *, data=None, timeout=60):
    return subprocess.run(command, check=True, input=data, text=True, stdout=subprocess.PIPE,
                          timeout=timeout).stdout.strip()


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class Cluster:
    def __init__(self, kubeconfig=DEFAULT_CONFIG, context=DEFAULT_CONTEXT):
        self.kubeconfig = str(Path(kubeconfig).expanduser())
        self.context = context
        self.command = ["kubectl", "--kubeconfig", self.kubeconfig, "--context", context]

    def get(self, kind, name="", namespace=NS, *, missing_ok=False):
        args = [*self.command, "get", kind, "-o", "json"]
        if name:
            args.append(name)
        if namespace:
            args.extend(["-n", namespace])
        if missing_ok:
            args.append("--ignore-not-found")
        result = run(args)
        return None if missing_ok and not result else json.loads(result)

    def image(self, pin):
        image = self.get(IMAGES, pin["name"])
        uid = image["metadata"]["uid"]
        spec, status = image["spec"], image["status"]
        require(uid == pin["uid"] and spec["targetStorageClassName"] == SC
                and status["progress"] == 100 and any(c["type"] == "Imported" and c["status"] == "True"
                                                       for c in status["conditions"]), "Unexpected image identity or status")
        if "url" in pin:
            require(spec["sourceType"] == "download" and spec["url"] == pin["url"], "Unexpected base source")
        else:
            require(spec["sourceType"] == "export-from-volume", "Expected a JATT export")
        derived = self.get("sc", status["storageClassName"], None)
        params = derived["parameters"]
        require(derived["provisioner"] == "driver.longhorn.io" and params["numberOfReplicas"] == "1"
                and params["backingImage"] == "vmi-" + uid, "Unexpected image storage class")
        backing = self.get("backingimages.longhorn.io", params["backingImage"], LONGHORN)["status"]
        require(backing["checksum"] == pin["sha512"] and len(pin["sha512"]) == 128 and
                any(d["state"] == "ready" for d in backing["diskFileStatusMap"].values()),
                "Unexpected backing image checksum or availability")
        return status["storageClassName"]

    def preflight(self):
        sc = self.get("sc", SC, None)
        require(sc["provisioner"] == "driver.longhorn.io" and sc["parameters"]["numberOfReplicas"] == "1",
                "Expected one Longhorn replica")
        nodes = self.get("nodes", namespace=None)["items"]
        require(len(nodes) == 1, "Expected the single-node JATT cluster")
        conditions = {c["type"]: c["status"] for c in nodes[0]["status"]["conditions"]}
        require(conditions["Ready"] == "True" and all(conditions[k] == "False"
                for k in ("MemoryPressure", "DiskPressure", "PIDPressure")), "Node under pressure")
        disks = self.get("nodes.longhorn.io", namespace=LONGHORN)["items"][0]["status"]["diskStatus"]
        require(any(d["storageAvailable"] > 96 * 2**30 and
                    {"Ready", "Schedulable"} <= {c["type"] for c in d["conditions"] if c["status"] == "True"}
                    for d in disks.values()), "Insufficient ready storage")
        print(run([*self.command, "top", "nodes"]), flush=True)
        return sc["parameters"]

    def create(self, manifest):
        result = run([*self.command, "create", "-f", "-", "-o", "json"], data=json.dumps(manifest))
        return json.loads(result)["metadata"]["uid"]

    def remove(self, kind, name, uid, endpoint):
        obj = self.get(kind, name, missing_ok=True)
        if obj is None:
            return
        labels = obj["metadata"]["labels"]
        require(obj["metadata"]["uid"] == uid and labels.get("app.kubernetes.io/managed-by") == "harvester-image-baker",
                f"Refusing to remove unverified {name}")
        options = {"apiVersion": "v1", "kind": "DeleteOptions", "propagationPolicy": "Foreground",
                   "preconditions": {"uid": uid}}
        if not obj["metadata"].get("deletionTimestamp"):
            run([*self.command, "delete", "--raw", endpoint + "/" + name, "-f", "-"], data=json.dumps(options))
        run([*self.command, "wait", "--for=delete", kind + "/" + name, "-n", NS, "--timeout=240s"], timeout=250)


def cache_inputs():
    """Snapshot the public cache inputs once for the entire batch."""
    data = {}
    for name in ("containers.json", "cache.sh"):
        path = INPUTS / name
        require(path.is_file() and not path.is_symlink(), f"Invalid cache input: {name}")
        data[name] = path.read_bytes()
    pins = json.loads(data["containers.json"])
    args = []
    for role, repo in CONTAINERS.items():
        pin = pins.get(role) if isinstance(pins, dict) else None
        digest = r"sha256:[0-9a-f]{64}"
        require(isinstance(pin, dict) and re.fullmatch(re.escape(repo) + "@" + digest, str(pin.get("source")))
                and re.fullmatch(digest, str(pin.get("config"))),
                f"Missing or invalid {role} GHCR pin in containers.json")
        args.extend((role, pin["source"], pin["config"]))
    # Only fixed names and validated digest references enter the guest command.
    script = f"""bash -s -- "$runtime" {' '.join(args)} <<'JATT_CACHE'
{data["cache.sh"].decode()}
JATT_CACHE
"""
    return script, {name: hashlib.sha256(content).hexdigest() for name, content in data.items()}


def provision(plan, ip, key, target, cache_script):
    ssh = ["ssh", "-F", "/dev/null", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
           "-o", "ConnectTimeout=5", "-o", "StrictHostKeyChecking=accept-new",
           "-o", f"UserKnownHostsFile={key.parent}/hosts", "-i", str(key), f"devsy@{ip}"]
    for _ in range(40):
        if subprocess.run([*ssh, "true"], timeout=12, stderr=subprocess.DEVNULL).returncode == 0:
            break
        time.sleep(3)
    else:
        raise RuntimeError("Builder SSH unavailable")
    script = f"""set -euo pipefail
test "$(uname -m)" = x86_64
test "$(hostname -s)" = {plan.builder_vm_name}
cloud-init status --wait
"""
    script += (INPUTS / f"{target}.sh").read_text() + "\n" + cache_script + (INPUTS / "seal.sh").read_text()
    result = subprocess.run([*ssh, "sudo -n bash -s"], input=script, text=True, stdout=subprocess.PIPE,
                            timeout=1800)
    print(result.stdout[-1400:], flush=True)
    result.check_returncode()
    versions = dict(line[5:].split("=", 1) for line in result.stdout.splitlines() if line.startswith("JATT "))
    require(versions.pop("sealed", "") == "yes" and all(versions.get(k) for k in
            ("git", "os", "runtime", "compose", "kernel", "qemu", "host", "machine",
             "work", "personal", "webtop", "available_bytes", "personal_source", "work_source", "webtop_source",
             "personal_codex", "personal_claude", "work_codex", "work_claude")), "Incomplete provisioning")
    return versions


def build(cluster, target, output, cache):
    cache_script, cache_hashes = cache
    baker = load_baker()
    pin = json.loads((INPUTS / "bases.json").read_text())[target]
    started = time.monotonic()
    params = cluster.preflight()
    base_class = cluster.image(pin)
    images = baker.list_harvester_images("kubectl", cluster.kubeconfig, cluster.context, NS)
    base = next(i for i in images if i.name == pin["name"] and i.storage_class == base_class)
    timestamp = datetime.now(timezone.utc)
    suffix = timestamp.strftime("%Y%m%d-%H%M%S-") + secrets.token_hex(3)
    name = "jatt-build-" + suffix
    prefix = RECIPES[target]["prefix"]
    image_name = f"jatt-{prefix}-webtop-{suffix}"
    print(f"Building {image_name} from {base.ref} using {name}", flush=True)
    plan = baker.BakePlan(
        kubectl_bin="kubectl", kubeconfig=cluster.kubeconfig, kube_context=cluster.context,
        vm_namespace=NS, image_namespace=NS, base_image=base, output_image_name=image_name,
        output_storage_class=SC, output_storage_params={k: params[k] for k in
            ("encrypted", "migratable", "numberOfReplicas", "staleReplicaTimeout")},
        cloud_init_template="", network="default/mgmt-untagged", cpu=4, memory="6Gi", disk="40Gi",
        ssh_user="devsy", ssh_port="22", ssh_flags=[], ssh_public_key="", builder_vm_name=name,
        export_timeout_seconds=1800)
    inputs = [Path(__file__), Path(baker.__file__), *(INPUTS / f for f in
              ("bases.json", "instance.yaml", "seal.sh", f"{target}.sh"))]
    hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in inputs}
    hashes.update(cache_hashes)
    vm_uid = pvc_uid = None
    with tempfile.TemporaryDirectory() as tmp:
        key = Path(tmp) / "key"
        run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-C", name, "-f", str(key)])
        data = (INPUTS / "instance.yaml").read_text().replace(
            "{{HARVESTER_SSH_PUBLIC_KEY}}", key.with_suffix(".pub").read_text().strip())
        data += f"\nhostname: {name}\n"
        if target == "ubuntu":
            # Harvester needs the guest agent to discover the builder IP before SSH.
            data += """runcmd:
  - |
    set -eu
    sed -i -E 's#https?://[a-z.]*ubuntu.com/ubuntu/?#https://archive.ubuntu.com/ubuntu/#g' /etc/apt/sources.list.d/ubuntu.sources
    apt-get -o Acquire::ForceIPv4=1 -o Acquire::Retries=3 -qq update
    DEBIAN_FRONTEND=noninteractive apt-get -o Acquire::ForceIPv4=1 -qy install qemu-guest-agent
    systemctl enable --now qemu-guest-agent
"""
        try:
            pvc_uid = cluster.create(baker.build_pvc_manifest(plan))
            vm_uid = cluster.create(baker.build_vm_manifest(plan, data, use_secret=False))
            ip = baker.wait_for_vmi_ip(plan)
            pvc = cluster.get("pvc", name + "-rootdisk")
            volume = cluster.get("volumes.longhorn.io", pvc["spec"]["volumeName"], LONGHORN)
            require(pvc["metadata"]["uid"] == pvc_uid and pvc["spec"]["storageClassName"] == base_class and
                    volume["spec"]["backingImage"] == "vmi-" + pin["uid"] and
                    volume["spec"]["numberOfReplicas"] == 1 and volume["status"]["robustness"] == "healthy",
                    "Unexpected builder disk")
            print("Provisioning and sealing", flush=True)
            versions = provision(plan, ip, key, target, cache_script)
            require(cluster.get("vm", name)["metadata"]["uid"] == vm_uid, "Builder was replaced")
            baker.stop_vm_and_wait(plan)
            require(cluster.get("pvc", name + "-rootdisk")["metadata"]["uid"] == pvc_uid,
                    "Builder disk was replaced")
            manifest = baker.build_export_image_manifest(plan)
            manifest["metadata"]["annotations"].update({"jatt.dev/base-uid": pin["uid"],
                "jatt.dev/base-sha512": pin["sha512"], "jatt.dev/inputs": json.dumps(hashes, sort_keys=True)})
            uid = cluster.create(manifest)
            print(f"Exporting {image_name} ({uid})", flush=True)
            baker.wait_for_image_export(plan)
            backing = cluster.get("backingimages.longhorn.io", "vmi-" + uid, LONGHORN)
            record = {"name": image_name, "uid": uid, "cache": "v1", "sha512": backing["status"]["checksum"],
                      "started": timestamp.isoformat(), "base": pin, "inputs": hashes, "versions": versions}
            record["storageClass"] = cluster.image(record)
            record["seconds"] = round(time.monotonic() - started, 1)
            path = output / (image_name + ".json")
            with path.open("x") as f:
                json.dump(record, f, indent=2)
                f.write("\n")
            print(f"Export complete in {record['seconds']}s. Candidate record: {path}", flush=True)
            return record
        finally:
            if vm_uid:
                cluster.remove("vm", name, vm_uid, f"/apis/kubevirt.io/v1/namespaces/{NS}/virtualmachines")
            if pvc_uid:
                cluster.remove("pvc", name + "-rootdisk", pvc_uid, f"/api/v1/namespaces/{NS}/persistentvolumeclaims")
            print(f"Builder cleanup complete after {time.monotonic() - started:.1f}s", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("targets", nargs="*", metavar="IMAGE",
                        help=f"One or more of {', '.join(RECIPES)}. Default: all (alias: both)")
    parser.add_argument("--output", type=Path, default=image_state() / "builds")
    parser.add_argument("--no-activate", action="store_true", help="Record candidates without selecting them")
    parser.add_argument("--kubeconfig", default=DEFAULT_CONFIG)
    parser.add_argument("--context", default=DEFAULT_CONTEXT)
    args = parser.parse_args()
    requested = args.targets or list(RECIPES)
    if requested == ["both"]:
        requested = ["rocky", "ubuntu"]
    if len(set(requested)) != len(requested) or not set(requested) <= RECIPES.keys():
        parser.error("Choose each registered image at most once")
    targets = [name for name in RECIPES if name in requested]
    cache = cache_inputs()
    args.output.mkdir(parents=True, exist_ok=True)
    image_state().mkdir(mode=0o700, parents=True, exist_ok=True)
    cluster = Cluster(args.kubeconfig, args.context)
    with (image_state().parent / "image-build.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        records = {}
        for target in targets:
            print(f"JATT target={target}", flush=True)
            records[target] = build(cluster, target, args.output, cache)
        if not args.no_activate:
            activate(records)


if __name__ == "__main__":
    main()
