# JATT Harvester images

In **JATT → VM images**, check one or more systems and click **Prebuild**.
The panel checks each registered recipe, its provisioning script, its
pinned Harvester base and the three container pins. Missing or invalid
container pins block both targets before a builder is created.
Node health and capacity are checked again when the build starts.

Alternatively run the command below on Dakota
from the personal work-jatt root. Use Python 3, kubectl,
OpenSSH and an Arc Reactor kubeconfig with access to images, storage classes,
Longhorn, VMs and PVCs. The builder uses the existing management network
and a 4 vCPU, 6 GiB guest with a 40 GiB disk. Check available CPU and
memory before starting. The default command runs Rocky first, then Ubuntu.

```sh
python3 -Bu scripts/jatt_images.py
```

Pass `rocky` or `ubuntu` to rebuild one. Each export has a new name.
For a new build target, register its title and export prefix in `RECIPES`,
add its pin to `bases.json` and supply a matching provisioning script.
The dashboard reads the registry. Launch support is configured separately.
The last successful pair is selected in
`${XDG_STATE_HOME:-$HOME/.local/state}/jatt-devsy/images/current.json`.
Single-target builds update just that target. Selection happens atomically
after the requested builds finish. A failed second build leaves both
previous selections in place. Devsy defaults stay unchanged.

Build records live beside the selection in `builds/`. Use `--output DIR`
to store them elsewhere or `--no-activate` to leave the current selection
in place. The existing VS Code baker provides the
manifest and wait functions. Its interactive task is independent.

## Inputs and storage

[bases.json](bases.json) identifies the two already imported x86_64 cloud
images by namespace `default`, resource name, UID, source and Longhorn
SHA-512. These checksums identify the trusted cluster imports. The Ubuntu
`current` URL can change. Never replace the recorded checksum with the
latest URL's hash without verifying a new import. Review any base change
together with its successor export.

Both imported bases and exports target `longhorn-1`. Harvester generates a
separate class per backing image. The builder uses the base's class to
provision each disk and verifies its backing ID, actual replica count and
health. A blank disk on the generic class would lose the base OS. The
launcher checks the export and its derived class and requests `longhorn-1`
on each new machine. Leave cluster defaults alone.

The OS scripts install Git, the guest agent and the runtime. Ubuntu uses a
checksum-pinned Docker signing key and signed Stonking packages. Rocky uses
signed distribution packages and the provider's pinned Compose binary. The
package repositories move, so rebuilds record actual versions and are not
byte-for-byte reproducible. VKMS supplies the software display.
## Container cache

Rocky Podman and Ubuntu Docker each pull the three complete public GHCR
images pinned in [containers.json](containers.json). Both targets use the
same snapshot of the pins and [cache.sh](cache.sh). The guest receives no
checkout, Dockerfile, registry login or caller home directory. Each workspace
publisher installs its own tools. Baking never builds a container image,
installs missing tools or copies tools between profiles.

| GHCR repository | Guest tag |
| --- | --- |
| `joshyorko/work-jatt-prebuild` | `localhost/jatt-personal:v1` |
| `jyorko/work-jatt-prebuild` | `localhost/jatt-work:v1` |
| `joshyorko/webtop-os` | `localhost/jatt-webtop:v1` |

Each pull must succeed. The source and local tag must resolve to the same
ID, either the pinned Linux AMD64 config digest or, for Docker's containerd
store, the pinned index digest. Both workspaces run `gh`, `yq`, `python3`,
`/opt/jatt/codex/bin/codex` and `/opt/jatt/claude` with `--version` as
`vscode` with networking and pulls disabled. A failed check stops the export.
The record includes input hashes, source references, IDs, sizes and agent
versions. The guest must have over 4 GiB free before sealing.

To refresh a pin, wait for that repository's publish workflow to succeed.
Read the commit tag anonymously from GHCR and verify its digest against CI.
Set `source` to the repository with `@sha256:…` and `config` to the Linux AMD64
manifest's `config.digest`. For a multi-platform index, follow its Linux AMD64
descriptor to get the config digest. Verify both manifests are anonymously
readable and cross-check the index and config with the publisher's build log. Review
the pin change before rebuilding. Rebuilding alone keeps tool versions fixed.

The `v1` local tags are scoped to the fresh VM and the launch record points
to its unique export. Earlier selections without a cache keep their original
pull behavior. New selections require the matching checkout support.

Harvester provider 1.4.0's bundled Rocky bootstrap previously failed its
unprivileged cloud-init status check on `/run/cloud-init/cloud.cfg`. The
builder checks cloud-init as root and runs [seal.sh](seal.sh) before the
export. The SSH private key stays in a temporary directory on Dakota.
[instance.yaml](instance.yaml) supplies a locked account with a unique
managed key on each clone. It installs no packages.

## Qualify, promote and roll back

1. Inspect the printed JSON record in `builds/`. Confirm the base,
   input hashes, versions, derived class and checksum. The machine hash and
   SSH host fingerprint are for rejecting reused builder identities.
2. Run `python3 -B -m unittest discover -s tests` for code changes.
3. Launch Work and Personal in turn with the selected images.
   Verify the bound PVC and Longhorn backing and one healthy replica.
   Compare machine IDs and SSH host keys with the builder and other clones.
   Confirm cloud-init finished, the workspace can list itself over its
   mounted socket, and Personal can open KVM as vscode.
4. Run the Webtop start task and forward the assigned guest loopback port
   over SSH. Check desktop input, Selkies controller logs, the checkout SHA
   and extensions. Close the tunnel and use the matching safe delete action.
   Verify disk cleanup before starting another VM.
5. To roll back one selection, use the previous build record as shown
   below. Set the target to `ubuntu` for a Stonking record. The launcher
   verifies the image against the live cluster on the next launch.
   Existing machines keep their original configuration.

```sh
PYTHONPATH=scripts python3 -B -c 'import json, sys, jatt_images as j
j.activate({sys.argv[1]: json.loads(j.Path(sys.argv[2]).read_text())})' rocky /path/to/previous-build.json
```

An interrupted or failed build may leave an incomplete export. Review its
exact UID and status before removing it. The builder removes only temporary
VMs and disks it created, using preconditions on the returned UIDs. Keep
known-good exports until their replacements have passed both profiles.
