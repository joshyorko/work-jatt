# Work Jatt

## Launch with Devsy on Harvester

In T3 Desktop on Dakota, choose **JATT** from the scripts menu. This opens
a local panel. Opening it or creating a worktree never provisions a machine.
If the preview opens before the server is ready, reload it after the terminal
prints the loopback address. Running JATT again reuses the existing server.

### Dashboard controls on Linux

Use the T3 scripts menu even when the dashboard is offline. The same commands
work from the checkout that started JATT.

| T3 script | Terminal command | Effect |
| --- | --- | --- |
| JATT | `python3 -B scripts/jatt_dashboard.py` | Open or start the dashboard. |
| Restart JATT | `python3 -B scripts/jatt_dashboard.py restart` | Start with the current local code. |
| Update & Restart JATT | `python3 -B scripts/jatt_dashboard.py update` | Fast-forward a clean `main` to `origin/main` and start the updated code. |
| Stop JATT | `python3 -B scripts/jatt_dashboard.py stop` | Close the dashboard and local forwards. |

The controls refuse to stop active jobs, tasks or pairing requests. Restarting
briefly disconnects local forwards. Running VMs and selected images stay in place.
Keep the new server terminal open. Connected dashboards reload after restart.

**First upgrade from an older dashboard:** once jobs and tasks finish, press
Ctrl+C in its original JATT terminal. Run `git pull --ff-only origin main` on
your clean Personal main checkout, then choose **JATT**. Reload an older tab
once to pick up automatic refresh.

### Yorko Tower

See [Skyport design and playtesting](docs/SKYPORT_DESIGN.md) for the player
contract, regression checklist and decision log.

Skyport is Work-JATT’s optional 3D view of your workspaces in Yorko Bay.
Choose **Enter Skyport** next to **Machines** to start on Yorko Tower’s
observation deck or resume your last landing.

To open Skyport immediately in a regular Git checkout, create an empty
`.git/jatt-skyport-first` file at the project root and use **Restart JATT**
when jobs and connected sessions are finished. This local preference pauses
machine discovery and forward restoration at startup. Choose **Machines**
then **Load machines & reconnect forwards** to enable the usual monitor for
that run. Open `http://127.0.0.1:18763/#machines` to skip the automatic entry.
Remove the preference and restart to restore the default launch behavior.

Choose **Destinations** next to **Machines** to inspect a workspace without
flying. Check the profile and workspace ID before opening a tool. **Open T3**
and **Open Webtop** open connected services in a new tab. If the desktop is
disconnected, choose **Connect Webtop**, then **Open Webtop** when ready.
To start a disconnected T3 service, use the machine card. The editor picker
shares the current profile's IDE setting with the dashboard.

#### Places and connected flight

**Destinations** shows Places first, even with machine checks paused. **Visit
now** takes you straight to Yorko Tower, the Infinity fitting station, the
submerged galleries or the orbital observatory. **Travel by vehicle** starts
a guided trip with the appropriate module. Steer to take the helm. **Guide
me** resumes the approach. Choose **Dock** when in range, walk around, then
reboard for the return. **Tower** lets you end a journey. **Machines** leaves
the journey saved; reopening restores the station or restarts the active leg.

For the shared Ascent player, connect a compatible Ascent installation as
described below. The separately supplied content directory contains the
versioned player and optional tower exports. Set `JATT_SKYPORT_CONTENT` to
its absolute path or put that path alone in `.git/jatt-skyport-content` in a
regular checkout. Restart after changing content. Only reviewed manifests
and matching files are served. Keep this directory outside the repository.
Without the tower export, the player uses the standard Skyport deck. Without
the player export the HUD identifies Skyport controls. If a verified player
fails to load, check the content directory and reload or choose the explicit
fallback. The standalone civilian needs neither connection.

To boost, **hold Space to lift**, then hold **W + either Shift** in flight.
Release to coast and press **X** to brake. Standalone builds speed over several
seconds. Connected acceleration depends on the verified player pack; selecting
a newer game folder alone does not update it. To mute the local engine sound
for this visit, choose **M → Controls / Settings → Engine sound**.

* Walk along the cyan markings to **Infinity**. Press **E** or tap the prompt.
  The 14 appearance profiles share two base rigs (42 and 85). Configure up
  to two modules and choose a finish for the 85. The loadout is stored in
  this browser under the selected Work or Personal profile.
* With Tower 3 installed, walk through the open door on the right to find
  Infinity. The displays and the Fabricator farther inside also open gear
  settings. Walk left from spawn onto the lift and press **E** to reach the
  marine bay. At the quay, choose **Destinations → Underwater → Travel by
  vehicle** to form Nautilus outside the bay. Use the lift again to go up.
* **M**, controller **Start** or **Menu** pauses local play. **Esc** or **B**
  goes back. Choose **Places** or use **Destinations** directly. Choose **Debug**
  or press **F5** during play to compare temporary tuning. Changing a setting
  pauses progress saves until you leave Skyport. Presets are opt-in.
* **T** or **Radio** opens a local tape player. Pick
  an audio file and press Play. Online embeds are unavailable on this origin.
  Audio stays on this device and must be selected again after reload.
* **WASD** walks or steers, **Shift** sprints or boosts, **Space** lifts or
  catches a fall, **X** brakes, **N** descends, **V** switches the visor and
  **Q** orbits. Drag or use arrows to aim. **B** toggles armour.
* Lift off before pressing **1** for Longwing, **2** for Nautilus or **3**
  for the standard pod. Once the boarding prompt appears, press **C** to
  board. **C** again switches to the outside view while keeping the vehicle.
* At the helm, **W/S** thrust forward or reverse, **A/D** or **←/→** turn,
  and **↑/↓** rise or dive. Drag to look around. Release thrust to coast;
  hold **X** to brake. Steering takes over a guided trip. Choose **Guide me**
  to resume it.
* To switch back to your suit, press **F** once or choose **Return to suit**.
  Wait for the hull to retract. This works at the helm, while walking
  in the cabin, or from the outside view. Pressing **F** in the suit can form
  a craft again.
* **E** stands or sits. Walk back with **S** to the workbench. Stop and press **K**, then
  **E** to cut and **E** to install the positioning fan. Use **K** at the
  sealed Nautilus helm to deploy it. The fan lasts for the current visit.

#### Skyport controls and compatibility mode

In Skyport, walk with WASD or the touch stick. The console is ahead on the
right. Walk in through the open side
and choose **Use console**. Back out the same way. You can also open
**Destinations** anywhere in free flight.

* Choose **Fly to** for a guided trip from the Tower. Steer or brake to take
  over. Choose **Visit** to go directly to the roof and inspect the workspace.
* On a roof, choose **Inspect**. **F** uses the nearby console, inspects a
  destination or opens the list. A shared roof lists its workspaces by ID.
  Landing never opens a tool. **Escape** closes inspection first.
* **Tower** or **Home** returns to the launch pad. **Machines** returns to JATT.
  Reopening the deck in this tab restores the suit, camera and last valid
  landing for the profile. A missing destination resets the trip.

#### Optional Passage journeys in compatibility mode

With a compatible local Ascent installation, choose **Infinity** on Yorko
Tower. Walk forward and choose **Equip 85**. Back away during fitting to
reverse it. Choose **Form Longwing** for orbit or **Form Nautilus** for the
submerged station. Board, choose **Engage drive**, then **Dock** at arrival.
**Walk cabin** pauses travel. **Take helm** returns to the controls. Reboard
and engage drive to return. **Exit to deck** closes the scene at any time.
**Arc Fabricator** changes finishes and fits paired vanes for Nautilus.

Free exploration works without loading machines. Only a verified destination
offers **Inspect workspace** at a station console. The host dashboard checks
the identity before showing tools. Local progress is separate per profile
and destination. The scene runs in a dedicated browser worker and loads only
allowlisted, hash-checked resources. Missing parts can disable an individual
journey or the entire scene. The regular Skyport flight remains available.

#### West workspace

Choose a West destination and fly there or use **Visit**. Close inspection
if it is open. Walk toward the lit arch with **W** or the touch stick, then
choose **Enter West** or press **E** (**G** with Skyport controls). Inside, walk with WASD or the stick
and look around with the arrow keys or by dragging. Switch between a studio
and a briefing room. **Exit to roof**, **G** or **Escape** returns to your
landing. The room remembers the layout in this browser for that profile
and verified workspace. A replacement workspace gets its own layout.

The arch loads on approach. The room loads only when you enter. Cancel a
slow entry or retry a failed one from the same roof. Neither the door nor
the room starts a machine operation. Use **Inspect** on the roof for tools.

Roof labels report the VM, connection or task state. A failed task can need
attention while its VM is running. Agent activity stays unknown. A service
connection cannot establish what an agent is doing.

In the dashboard's **Destinations** list, enter a map seed and choose **Apply**
to replay a skyline. **Regenerate** picks a new seed. **Default** restores
6327. Each profile remembers its map and roof assignments in this browser.
Changing the seed resets your return position. The Tower, landmark roofs,
bridges and course stay in place. New arrivals share the least occupied roof.
See the [trip checks and limitations](docs/yorko-bay.md).

Click the tower ring for a flyout. Tap a running machine's suit to see
its move, then tap again during the move to open that suit in the armory.
The sun or moon opens the armory, even with no machines running. Choose
Courier or Survey for a civilian flight. Drag to rotate, use left and right
to switch pilots, or up and down to turn. With Ascent connected, the armory
opens on Mark 85 and **Deploy** cycles Pulse, Prism, Nova and unarmed.

Choose **Fly** in the armory to enter Skyport. Hold **Space** or **Lift** to leave
the roof. Or sprint off the edge with **Shift + W**, then tap **Space** to
catch, press **X** to brake or release and press **Shift** again to boost.
An automatic catch protects the last few metres. In powered flight, release
the controls to hover. Tap a direction to nudge the suit
or hold it to accelerate. Hold **C** to line up a rooftop landing, then hold
**Q** to descend. Over water, the suit skims the surface.

| Flight | Keys |
| --- | --- |
| Forward / back | W / S |
| Strafe left / right | A / D |
| Climb / descend | Space / Q |
| Steer and pitch | Arrows or drag the view |
| Orbit without turning the suit | Right drag, or choose **Orbit** and drag |
| Level the view and follow the suit | R or double-click the view |
| Change camera distance | Scroll |
| Fine control | Hold C |
| Boost / brake | Shift / X |
| Coast on momentum | Hold L |
| Return to the launch roof | Home or **Tower** |
| Show controls | H |

On touchscreens, steer by dragging the view. Use the left stick to move
and hold **Fine** for small corrections. Choose **Start course** to race
through ten gates. The clock starts at takeoff. **Armory** returns to suit
selection. The harbor has its own flight controls. With Ascent connected,
machine flyouts and duels use its movement and reactor simulation.

Choose **Fight**, pick a rival with the arrows, then **Start fight**. Win
two rounds against the computer. Use the on-screen buttons or these keys.

| Action | Keys |
| --- | --- |
| Move | A / D or left / right |
| Jump / sustained flight | Tap / hold W or up |
| Guard on deck / descend in flight | S or down |
| Air boost / brake | Shift / X |
| Punch / kick | J / K |
| Fire / chest beam | L / I |
| Pause / resume | P |
| Return to JATT | Escape |

Chain three punches for an uppercut. A shot costs 22 energy and a beam
costs 75. Guarding recovers energy. Leaving the tab pauses the match.
Combat is local and has no access to machine actions.

The local [CC0 assets from Poly Haven](https://polyhaven.com/license) include
[Shanghai Bund by Greg Zaal](https://polyhaven.com/a/shanghai_bund),
[Belfast Sunset by Dimitrios Savva, Greg Zaal and Jarod Guest](https://polyhaven.com/a/belfast_sunset_puresky),
[Rock Face 04 by Dimitrios Savva](https://polyhaven.com/a/rock_face_04) and
[Aerial Asphalt 01 by Rob Tuytel](https://polyhaven.com/a/aerial_asphalt_01).
Three.js is served locally under its [MIT license](scripts/dashboard/three.LICENSE).

Skyport needs WebGL 2. Its articulated pilot, city and movement are bundled
with Work-JATT. Try `python3 -B tests/dashboard_demo.py` from a clean checkout
and open the printed loopback URL for a simulated workspace. No VM, Josh
Room, Ascent installation or asset download is needed. Without WebGL 2,
use **Destinations** and the regular dashboard. If Chrome reports **Skyport
off**, check graphics acceleration and WebGL 2 in `chrome://gpu`.

Optional Ascent compatibility checks `JATT_ASCENT_ROOT` first, then the saved
**Work-JATT: Connect Ascent** folder, then `~/.t3/projects/yorko-ascent`.
The host checks all 13 local pins in `scripts/jatt_ascent.py` before offering
the connected roster, then verifies each request again. A missing, partial
or incompatible installation selects the civilian pilot. Reload to retry
after restoring files. Keep private modules and models outside this repository.

### Connect a local Ascent folder

In T3 Code, open Work-JATT on the dashboard host and run **Connect Ascent**
beside **JATT**. Select the game root and choose **Verify and connect**. The
task prints verification and player pack status in its terminal. On a host
without a GTK 3 desktop picker, enter the folder path at the prompt instead.
Cancel or leave it blank to keep the old selection. This task uses the same
folder preference as VS Code. It does not install packs or restart JATT.

In a trusted **local** VS Code window on the Linux computer running JATT,
choose **Work-JATT: Connect Ascent** in the Command Palette or **Run Task**.
The command needs Python 3 and the local Work JATT extension. To package it,
run `python3 .devcontainer/scripts/stage-work-jatt-extension.py` and use
**Extensions: Install from VSIX** with `~/.cache/work-jatt/work-jatt.vsix`.
An installation inside a remote workspace cannot configure the local host.

1. The command checks the current folder. Choose **Pick Ascent folder** to
   select a different game root. Include the original models and the matching
   Three.js dependencies. A failed check leaves the previous choice intact.
2. If verification fails and Josh Room is available, **Enter Room…** opens
   its native picker after confirmation. It can switch folders. Return to
   Work-JATT, run **Connect Ascent** again and pick the restored game root.
3. The command saves only the selected path in the local user state directory.
   The environment override still wins. If JATT is running, wait for jobs,
   tasks and pairing to finish, then choose **Restart JATT**. This interrupts
   local forwards. The regular dashboard works without Ascent.

The command never starts T3, copies assets, launches a VM or enters a Room
on startup. Cancelling either picker leaves the current connection alone.

### Launch a workspace

1. Under **VM images**, check the images you want and click **Prebuild**.
   The button names your selection. You can build just one system, or
   select both to build in sequence. Unchecked images keep their selections.
   Previous exports remain available for rollback.
2. Choose **Work** or **Personal** at the top. Machines and tasks follow
   the selected context. Choose Ubuntu with Docker or Rocky 10.2 with
   Podman. Choose **VS Code** or **VS Code Insiders** under **IDE**.
   Check **Open on launch** to open the editor, then click **Launch**.
   Leave it unchecked to launch without opening an editor.
   **Open Webtop on launch** starts the desktop during workspace setup.
   The requesting tab navigates to the forwarded desktop once connected.
   Use Back to return to JATT.
3. To open a running workspace, choose the IDE on its machine card and
   click **Open**. Each profile remembers the choice in this browser tab.
   For an on-demand desktop, click **Open Webtop** on a running machine.
   Devsy forwards the desktop to a private local port. Reconnect reuses a
   healthy tunnel. Keep the JATT terminal running while using that connection.
4. **Check** compares attached Devsy environment and secret names with
   exported names in the workspace. It does not display or compare values.
   **Install & start** runs the checkout's T3 service task inside the VM.
   It defaults to nightly on fresh installs and keeps an existing CLI.
   A connected service shows **Open T3** instead. Choose **Create pairing token**
   only when adding a client. The one-use token is valid for five minutes.
   Reopening the JATT dashboard restores local forwards for running services
   on verified machines. Neither service needs VS Code. Closing a tab keeps
   the dashboard running. Stopping its terminal closes the local forwards.

Closing a browser tab never deletes a machine. Use **Delete** on the
matching row and type the full workspace ID. Stale or unverified records
cannot authorize deletion.

For a terminal menu, run `python3 scripts/jatt-devsy.py launch`. Enter a
number or name at either prompt. Press Enter to cancel before creating a VM.
Work uses the `work` context, `jyorko/work-jatt` and the work prebuild.
Personal uses `default`, `joshyorko/work-jatt` and Wolfi with KVM.
Work defaults to VS Code. Personal defaults to VS Code Insiders.
To override the editor for one terminal launch, pass `--ide vscode` or
`--ide vscode-insiders`. Add `--headless` to keep the local editor closed.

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
current reviewed pin is `7eb26882b3c1b240ef7bec45be12d53cfe0f8ffe`.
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

The Personal workspace uses prebuilt tools when available. The post-start
hook verifies the runtime, applies user configuration and stages VS Code
extensions. For example,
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
The default tools are gh, yq, Python, Codex and Claude Code. Review,
Apptainer and their helpers are no longer part of the default setup.
New workspace images contain public CLI binaries. Existing user installations
take precedence and credentials stay in the individual workspace.
The fallback bootstrap uses the official standalone installer for Codex.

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

## Personal KVM

The Personal Compose service remains privileged and maps the guest's
`/dev/kvm`. The guest must provide nested virtualization and allow access.
The Work Compose service does not add a KVM request.

The Personal workspace uses Wolfi.
Its entrypoint registers the **actual device GID** in the container account
database and adds `vscode` to that group. This is necessary because Devsy's
[SSH identity setup](https://github.com/devsy-org/devsy/blob/v1.24.0/pkg/ssh/server/exec_identity_unix.go#L207)
loads groups from the account database; a hardcoded Docker `--group-add` alone
is insufficient. The image also preserves the user's existing supplementary
groups through rootless crun/krun using the documented
[`run.oci.keep_original_groups` annotation](https://github.com/containers/crun/blob/main/crun.1.md#runocikeep_original_groups1).
Device ownership and modes on the host are never changed.

The startup diagnostic checks device access and krun registration. To
exercise the runtime inside the Personal workspace, run:

```sh
bash .devcontainer/scripts/check-kvm-runtime.sh
podman run --rm --network=none --runtime=krun docker.io/library/alpine:3.22 /bin/echo krun-ok
```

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

The **Publish Harvester image** workflow publishes the Personal workspace
to `ghcr.io/joshyorko/work-jatt-prebuild` with a Git commit tag and records
its digest in the run summary. Work publishes independently to
`ghcr.io/jyorko/work-jatt-prebuild`. The [VM baker](scripts/images/README.md#container-cache)
pulls both images and Webtop anonymously by digest. Cached launches select
the matching local tag automatically.

Devsy resolves the image from the Compose service for this workspace.
`--prebuild-repo` applies to Devsy's image build lookup and does not select
the image for Compose startup. Codespaces templates are published separately
by GitHub. Workspace hooks still prepare the user home at launch.
