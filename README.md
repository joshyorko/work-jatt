# Work Jatt

## Launch with Devsy on Harvester

In T3 Desktop on Dakota, choose **JATT** from the scripts menu. This opens
a local panel. Opening it or creating a worktree never provisions a machine.
If the preview opens before the server is ready, reload it after the terminal
prints the loopback address. Running JATT again reuses the existing server.

1. Under **VM images**, check the images you want and click **Prebuild**.
   The button names your selection. You can build just one system, or
   select both to build in sequence. Unchecked images keep their selections.
   Previous exports remain available for rollback.
2. Choose **Work** or **Personal** at the top. Machines and tasks follow
   the selected context. Choose Ubuntu with Docker or Rocky 10.2 with
   Podman and click **Launch**. The editor checkbox is optional.
3. On a running machine, click **Start Webtop**, then **Open Webtop**.
   Devsy forwards the desktop to a private local port. Reconnect reuses a
   healthy tunnel. Keep the JATT terminal running while using that connection.
4. **Check** compares attached Devsy environment and secret names with
   exported names in the workspace. It does not display or compare values.
   **Install & start** runs the checkout's T3 service task inside the VM.
   It defaults to nightly on fresh installs and keeps an existing CLI.

Closing a browser tab never deletes a machine. Use **Delete** on the
matching row and type the full workspace ID. Stale or unverified records
cannot authorize deletion.

For a terminal menu, run `python3 scripts/jatt-devsy.py launch`. Enter a
number or name at either prompt. Press Enter to cancel before creating a VM.
Work uses the `work` context, `jyorko/work-jatt`, VS Code and the work prebuild.
Personal uses `default`, `joshyorko/work-jatt`, VS Code Insiders and Wolfi with KVM.

Use Devsy with `--provider-option` and `--log-format` (tested on 1.35.1).
Configure Harvester 1.4.0 or newer in both contexts with a kubeconfig and
cluster context. The launcher uses kubectl to check the selected export,
its UID, backing checksum and storage class. It passes the image pin and
managed SSH settings only to the new machine. A missing or replaced image
stops the launch. See [image maintenance](scripts/images/README.md).

Each launch requests `HARVESTER_STORAGE_CLASS=longhorn-1`. Harvester provider
1.4.0 uses this option for the writable disk of an ISO boot. QCOW2 root
disks use the image's own `lh-…` class to supply the backing image. On a
single node, use images configured for one replica and verify the bound
Longhorn volume's `spec.numberOfReplicas` and `status.robustness`.

```sh
python3 scripts/jatt-devsy.py launch work --runtime docker
python3 scripts/jatt-devsy.py launch personal --runtime podman
```

With an explicit profile, omit `--runtime` for Docker. Use `--branch NAME --headless` for a test checkout
without opening an editor. Start the [desktop](.devcontainer/webtop/README.md)
from the primary workspace. Forward `webtop:3000` privately. Access to the
rootful runtime socket grants control of the VM, so use trusted checkouts.

For CLI launches with Devsy SSH tunnel mode enabled, keep the launch terminal open while
working. When finished, press Ctrl+C once there to close that tunnel and
let the launcher record the verified identity. Use the dashboard or run
`python3 scripts/jatt-devsy.py delete work` or `python3 scripts/jatt-devsy.py delete personal`.

## Start the T3 service

The devcontainer selects the verified `wolfi-systemd` image, pinned to its tested
digest. Existing containers using the legacy `:wolfi` image need recreation
before running this task. Preserve their HOME volume when recreating them.
T3 starts only through the manual task, not the bootstrap hooks.

On a Linux host or inside the attached container, choose **Tasks: Run Task →
T3: Install and start service**. The task detects its environment and downloads
the official installer from
<https://t3.codes/install.sh> when `~/.local/bin/t3` is missing, then runs
`t3 service install` and `t3 service status` as the current user. Upstream owns runtime
installation, readiness checks, service updates, and recovery. Repeated runs
retain the installed CLI version and repair its service when needed.

Fresh installs default to the official **nightly** channel, matching the existing
T3 nightly data rather than downgrading it to stable. To choose stable for a new
installation, run `T3CODE_CHANNEL=stable bash .vscode/install-t3-service.sh`.
For an installed CLI, change channel explicitly with `t3 update --channel stable`;
upstream may require confirmation or an explicit downgrade option.

Alternatively, run `bash .vscode/install-t3-service.sh` as your normal user
(not with sudo).

Lingering keeps the user service running after logout and starts it at boot.
If lingering is disabled, host setup enables it using sudo authorization through
`SUDO_ASKPASS`, including when reinstalling after a complete uninstall.
Host mode installs and starts T3 without installing Claude Code, setting up
provider plugins, copying Devsy credentials, or modifying Git configuration.
The host still needs an active systemd user manager and user bus.

To uninstall T3, choose **Tasks: Run Task → T3: Stop and uninstall service**,
then select whether to keep or delete data and confirm in the dropdowns.
Alternatively, run one of these commands:

```sh
bash .vscode/uninstall-t3-service.sh --keep-data --confirm
bash .vscode/uninstall-t3-service.sh --delete-data --confirm
```

Choose whether to retain the default `~/.t3` data and service credentials or
delete them permanently, including worktrees and settings. Permanent deletion
requires confirmation; cancelling leaves everything intact.
Either option removes the service, launcher, runtime, and service configuration. On a host,
uninstallation disables lingering only when this setup enabled it; pre-existing
lingering is preserved. Inside the Dev Container lingering remains enabled for its
runtime. Host installation and uninstallation need sudo authorization through
`SUDO_ASKPASS` when changing lingering. Uninstallation refuses custom T3 data directories.

Run these commands inside the container as `vscode`:

```sh
~/.local/bin/t3 service status
~/.local/bin/t3 update
~/.local/bin/t3 service restart
~/.local/bin/t3 service uninstall
```

Restarting interrupts active turns and terminals. Finish work before restarting
or switching an existing service. If the retired Homebrew service is running,
the task stops before installation and prints the migration prerequisite. After
finishing its work, run:

```sh
brew services stop t3code-cli-main
brew uninstall t3code-cli-main
bash .vscode/install-t3-service.sh
```

The task preserves T3 data and existing `service.env` settings. If no telemetry
setting exists, it adds `T3CODE_TELEMETRY_ENABLED=false` to
`${T3CODE_HOME:-$HOME/.t3}/service.env`. Existing settings are retained. Changes to
that file apply on the next service start. The CLI and downloaded runtimes live
in the persisted home volume and survive container recreation.

A degraded system manager, including the image's known missing `/usr/bin/agetty`
warning, is reported without blocking setup when the required managers and user
bus work. The service keeps running after the task exits or SSH disconnects and
starts with the container. See [validation notes](docs/t3-service-validation.md)
for offline checks and the unverified runtime boundary.

## RCC Automation and Luna Factory V1

After Codex and Claude Code are available, the container bootstrap and runtime
repair hooks register the pinned `joshyorko/plugins` marketplace and enable
RCC Automation for both providers. They also install the native Luna Factory
V1 workflow and skill. The setup reads `.devcontainer/plugins.lock`; its
current reviewed pin is `df06e21e4a33b1a2c3ac07b9f10e5ad0877381b4`.
The shared provider setup is ported from
[upstream PR #12](https://github.com/jyorko/work-jatt/pull/12), merged at
`026e7fe6eda3742734822f96614ef39250b01d1c`; this fork deliberately invokes
the pinned installer's default V1 mode.

Run `bash .devcontainer/scripts/setup-provider-plugins.sh` to inspect or repair
the setup. It reports provider enablement, V1 files staged for T3, and live
service registration separately. `REGISTERED` means the running service
reported `luna-factory@1`. `UNVERIFIED` means no matching service report was
available. The script does not start or restart T3; enable Workflows in
Settings → Labs if the service reports it disabled. Start a fresh provider
session to discover RCC skills and the `luna-factory-t3` skill.
The upstream merge's live provider discovery and T3 registration were
unverified; static checks in this repository do not claim that live acceptance.

Run `bash .devcontainer/scripts/setup-provider-plugins.sh --rollback` to remove
only provider entries and unchanged V1 files recorded as created by Work-JATT.
Existing settings, V2 workflow files, and any modified or unowned files are
preserved.

### Keeping pins current

The [RCC Maintenance workflow](.github/workflows/rcc-maintenance.yml) runs the
[maintenance robot](automation/maintenance-robot/README.md) only when it is
dispatched manually. It updates `.devcontainer/plugins.lock` (validated with the
same checkout and Luna Factory V1 staging checks as the setup script), the
Josh Room pin, [rcc.env](rcc.env), GitHub Actions pins, and the robot's own
Python packages, then opens or refreshes one pull request on
`maintenance/automated`. Merging a plugins-pin update and rerunning the setup
script moves Codex and Claude Code to the new RCC plugin.

## Josh Room extension

This repository runs in a dev container. The lifecycle hooks in
[.devcontainer/devcontainer.json](.devcontainer/devcontainer.json) install the
Review tooling after the container is created, verify or repair the runtime each
time the container starts, and stage Josh Room before Devsy configures the IDE.
Devsy then installs the staged VSIX through its VS Code customization lifecycle.

The post-create hook delegates to named scripts in
[.devcontainer/scripts](.devcontainer/scripts), which install the Review
dependencies and the Homebrew Review package, build `fuse2fs` when it is
missing, and verify the runtime. The post-start hook runs
[.devcontainer/scripts/ensure-review-runtime.sh](.devcontainer/scripts/ensure-review-runtime.sh),
which verifies the runtime and reruns the bootstrap only when required state is
missing. The bootstrap also runs
[.devcontainer/scripts/stage-josh-room.sh](.devcontainer/scripts/stage-josh-room.sh),
which downloads the pinned Josh Room VSIX from its GitHub release, verifies its
SHA-256 checksum, and stores it at
`/home/vscode/.cache/josh-room/josh-room.vsix`. The
`customizations.vscode.extensions` entry points Devsy at that stable path, so
extension installation happens only after the VS Code server is available.

The version and SHA-256 checksum live in
[.devcontainer/josh-room.env](.devcontainer/josh-room.env). The
[maintenance robot](automation/maintenance-robot/README.md) keeps them on the
newest stable `vX.Y.Z-standalone-vsix` release: it reads the release's
`SHA256SUMS`, downloads and verifies the VSIX with
`.devcontainer/scripts/stage-josh-room.sh`, and only then proposes the new pin
in its pull request. To pin a release by hand, edit both values in that file and
run `bash .devcontainer/scripts/stage-josh-room.sh` to verify them.
The devcontainer extension path stays the same across releases.
Staging uses the current user's `~/.cache/josh-room`; set
`JOSH_ROOM_CACHE_DIR` to override it.

The bootstrap invokes each setup script through `/bin/bash`, so the lifecycle
does not depend on executable bits being preserved by the workspace checkout.
The runtime setup installs `gh`, `apptainer`, `squashfuse`, `gocryptfs`, `yq`, and Python 3, and
the final check reports a clear error if a required command is still missing.
The stable Review package is installed or upgraded from the
`joshyorko/tools/review` Homebrew formula.
Run `review owner/repo` with an explicit GitHub repository scope, or
`review org:your-org` for an organization. No Review source checkout is required.
Review inherits the shared OMP configuration and configures the Headroom provider
through `configure-headroom.sh`. The bootstrap also installs Codex using
[OpenAI's standalone installer](https://learn.chatgpt.com/docs/codex/cli),
noninteractively, into the persistent home volume. Startup verifies the managed
binary and launcher, so a preinstalled Homebrew or npm Codex does not satisfy
that check. New IDE terminals prefer `~/.local/bin`.

Bootstrap does not create or update a Review source checkout. Existing
`~/src/review` directories and user data are left untouched.
The Homebrew prefix remains part of the image rather than
the persistent `/home/vscode` volume, so a container rebuild may reinstall
Homebrew packages.

Josh Room is not on the Visual Studio Marketplace, so the
extension is staged locally rather than referenced by a Marketplace ID. To
install or reinstall it manually after attaching to VS Code, run:

    sh .vscode/install-josh-room.sh

Run the install command inside the attached devcontainer to update its
extension, or on the host to update the host's VS Code installation.
Reload the VS Code window after installation to load the new version.

The `$schema` entry in `devcontainer.json` points to
`.vscode/devsy-devcontainer.schema.json`. The standard Dev Container schema
only accepts Marketplace extension IDs, while Devsy also accepts the staged
VSIX filesystem path used here.

## Automation VS Code extension

The pin is [2.20.29, a scoped dogfood prerelease](https://github.com/automation-control-plane/automation-vscode/releases/tag/automation-vscode-v2.20.29),
selected explicitly rather than through GitHub's latest stable release.
The Linux x64 asset and its published checksum were independently downloaded
and verified, including the extension identity and target platform. See
[verification evidence](docs/automation-vscode-validation.md).

Automation uses the same Devsy lifecycle as Josh Room. Both fresh creation and
ready-runtime startup verify the pinned GitHub release VSIX and atomically stage
`/home/vscode/.cache/automation-vscode/automation-vscode.vsix`. Devsy installs
that stable path after its VS Code server starts. Josh Room and the bundled
Headroom setup extension remain installed separately; HOME volumes, runtime
settings, and authentication are unchanged. This does not use Marketplace IDs.

After verifying publication, update using the exact release tag and the actual
checksum manifest asset name supplied by the release owner:

```sh
bash .vscode/update-automation-vscode.sh automation-vscode-v2.20.29 automation-vscode-2.20.29-SHA256SUMS.txt
```

The updater matches exactly one Linux x64 asset checksum in the manifest,
verifies the downloaded VSIX, and only then replaces the pin. Failed downloads,
missing/duplicate checksums, and mismatched bytes preserve the previous pin and
cached VSIX files. Valid cached bytes avoid downloads; a damaged stable copy is
repaired from the verified version cache. `AUTOMATION_VSCODE_CACHE_DIR` overrides
the current user's default `~/.cache/automation-vscode` cache directory.
The pinned platform is Linux x64; other architectures fail before downloading.

The pinned release is publicly downloadable. Downloads first try the public asset URL,
then use existing `gh` authentication with access to
`automation-control-plane/automation-vscode`. No token is embedded in the pin,
command arguments, or workspace settings, and no interactive login is launched.
A fresh container without access needs existing approved GitHub authentication
before staging can succeed. A verified cache works without network access.

To install manually inside the attached Linux x64 devcontainer:

```sh
sh .vscode/install-automation-vscode.sh
```

This stages verified bytes, prepares the existing extension directories, and
tries `code-insiders` then `code`. It requires the exact
`automation-control-plane.automation-vscode@VERSION` entry from a successful
`--list-extensions --show-versions` call before reporting success. Reload the
window afterward. Running the helper on a host targets that host's editor.

Offline coverage: `python3 -m unittest discover -s tests -p test_automation_vscode.py -v`.
These fixtures do not establish live Devsy installation, GUI activation, debugger
behavior, or compatibility of bundled native tools with the Wolfi runtime.

## Headroom authentication

Headroom now requires `X-Headroom-Proxy-Token` in addition to each client's
OpenAI login. Setup configures the existing `HEADROOM_BASE_URL` for both Codex
and Review's shared OMP profile. It does not log in to OpenAI for you.

Connect to the workspace with VS Code. The bundled Headroom setup extension
opens a masked input box the first time; paste the proxy token there. It saves
the token in [VS Code SecretStorage](https://code.visualstudio.com/api/references/vscode-api#SecretStorage)
and passes it directly to the setup helper running inside the connected
container. No host terminal or Devsy secret commands are needed.

When the token changes, open the Command Palette (`Ctrl+Shift+P`), choose
**Headroom: Update Proxy Token**, and paste the replacement. Restart running
Codex and Review sessions after applying a token. Cancelling the prompt leaves
the previous configuration untouched; the command remains available later.

VS Code reuses its saved token on subsequent connections. SecretStorage does
not sync secrets between devices: when you connect from a different VS Code
client, enter the current token in that client's prompt. Tokens are scoped to
the Headroom endpoint so different proxies do not share credentials.

The existing helper applies the header to `~/.codex/config.toml` and
`~/.omp/profiles/review/agent/models.yml`, with mode `0600`. These runtime copies
remain in the container's persisted home volume so CLI clients can use them.
Existing model settings, other providers, and login files are preserved;
Codex's active provider becomes `headroom`. The extension never puts the token
in workspace settings, terminal commands, process arguments, or output logs.

The bootstrap packages the dependency-free extension from `.vscode/headroom`
into `~/.cache/headroom/work-jatt-headroom.vsix`; Devsy installs it alongside
Josh Room through the existing VSIX lifecycle. It activates only in a trusted
remote workspace. Python 3 installed by the bootstrap packages the VSIX; no npm
installation or Marketplace publication is needed.

Existing `HEADROOM_PROXY_TOKEN` environment injection and the helper's terminal
prompt remain available for automation. If no token is available during
bootstrap, the IDE still starts so VS Code can ask for it after connecting.
Runtime checks report configuration only, not an authenticated request.

## Review runtime and KVM

Set `containerEnv.REVIEW_RUNTIME` in `.devcontainer/devcontainer.json` to
`auto` (the default), `krun`, or `apptainer`, then recreate the devcontainer
when applying configuration changes. `auto` prefers Podman/krun and retains
Review's Apptainer fallback. An explicit `review --runtime ...` flag overrides
this preference. No Review wrapper or replacement package is installed.

Work-Jatt requests `runArgs: ["--device=/dev/kvm"]` alongside its existing
privileged mode. Devsy v1.24.0's Docker driver passes these arguments to the
container runtime in
[`addRunArgs`](https://github.com/devsy-org/devsy/blob/v1.24.0/pkg/driver/docker/runargs.go#L143).
This applies to the Docker driver, not every Devsy provider. The Linux host
must provide a working KVM character device and allow the launching container
runtime to access it. If you choose an Apptainer-only host without `/dev/kvm`,
also remove the device run argument so Docker can create the container.

The Wolfi image's KVM setup must be published before rebuilding Work-Jatt.
Its entrypoint registers the **actual device GID** in the container account
database and adds `vscode` to that group. This is necessary because Devsy's
[SSH identity setup](https://github.com/devsy-org/devsy/blob/v1.24.0/pkg/ssh/server/exec_identity_unix.go#L207)
loads groups from the account database; a hardcoded Docker `--group-add` alone
is insufficient. The image also preserves the user's existing supplementary
groups through rootless crun/krun using the documented
[`run.oci.keep_original_groups` annotation](https://github.com/containers/crun/blob/main/crun.1.md#runocikeep_original_groups1).
Device ownership and modes on the host are never changed.

Bootstrap and each startup report character-device read/write access and
Podman's krun registration. These are advisory diagnostics, so the IDE and
automatic fallback remain available. They do not prove VM execution. Neither
a fresh image build nor real KVM operation has been validated for this change.
After the updated Wolfi image is published, rebuild through your existing
Devsy workspace on its host without deleting volumes, then reconnect and run:

```bash
id
ls -ln /dev/kvm
test -c /dev/kvm && test -r /dev/kvm && test -w /dev/kvm
podman info --runtime=krun --format '{{.Host.OCIRuntime.Name}}'
podman run --rm --network=none --runtime=krun docker.io/library/alpine:3.22 /bin/echo krun-ok
podman pull ghcr.io/joshyorko/review:stable
LUNA_FACTORY_ENABLED=1 review factory-verifier-probe krun ghcr.io/joshyorko/review:stable
LUNA_FACTORY_ENABLED=1 review --runtime krun joshyorko/review
bash .devcontainer/scripts/check-review-runtime.sh
```

Confirm Review reports `runtime=krun` and the packaged Factory verifier returns
an available receipt. If permissions pass but launch fails, check the runtime's
supplementary groups, cgroup device policy, and host nested KVM support. Existing
persistent home data and tool settings must remain in place during recreation.

## T3 workspace extension

The devcontainer stages and installs the Work JATT extension alongside Josh Room,
Automation VS Code, and Headroom. Use **T3: Add Projects** to select nested JATT
folders, **T3: Create Pairing Token** to connect another device, and
**T3: Apply Gainwell Nightly** to apply the theme. The T3 install task also prepares
native Claude Code and forwards the supported service credentials.

Omarchy Webtop is optional: the default starts only Work-JATT. Run
**Omarchy: Build and start Webtop** when you want the desktop. See
[Webtop setup](.devcontainer/webtop/README.md).

## Harvester registry image

The **Publish Harvester image** workflow builds the Work-JATT runtime tools
into `ghcr.io/joshyorko/work-jatt-prebuild`. It tags each image with its Git commit
and records the digest in the run summary. Give the Harvester Docker host pull
access to the package, then set `WORK_JATT_IMAGE` in
`.devcontainer/webtop/.env` to the digest reference from that summary.

Devsy resolves the image from the Compose service for this workspace.
`--prebuild-repo` applies to Devsy's image build lookup and does not select
the image for Compose startup. Codespaces templates are published separately
by GitHub. Workspace hooks still prepare the user home at launch.
