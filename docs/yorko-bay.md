# Skyport trip checks in Yorko Bay

The [Tower controls](../README.md#yorko-tower) cover both routes. The
dashboard owns every machine action. The 3D view gets roof assignments,
status labels and a way to open the same inspection dialog as the dashboard.

## Where the boundary sits

* The launch form selects the profile. The event stream and status responses
  carry revisions. Older responses cannot replace newer inventory. The server
  lists only workspaces that match a saved launch record. It derives an opaque
  identifier from the profile and verified identity. Names alone cannot keep
  a panel open after replacement.
* The browser assigns verified identities to the four existing roofs. It
  keeps surviving assignments and fills the least occupied roof first. A
  shared marker shows a failed task first unless the pilot selected a specific
  workspace. The list shows each workspace. A launch awaiting verification
  appears only in the list. A task or a tunnel supplies no agent progress.
* The inspection panel uses the machine card's editor and desktop controls.
  A service link requires same-origin user navigation. Before redirecting to
  loopback, the server checks inventory, live identity, the current forward
  and the service response. A disconnected desktop requires an explicit
  connection request. Inspection leaves navigation to the user when it is
  ready. The dashboard retains its existing launch options.
* The map seed changes the generated city blocks. The shared layout defines
  the deck, room, collision bounds, landmark pads and bridges. Guided flight
  climbs above the tallest solid before crossing the bay. The pilot can take
  over at any time. Saved landings must still fit the roof and clear its walls.

## Local Ascent comparison

The read-only comparison covered movement, camera, atmosphere, materials and
contact. The newer Passage build couples walking and flight to room and world
state. Its camera changes with the activity and load. Altitude changes the
haze, and brushed surfaces use reflections and fine texture. Contact drives
stride and landing transitions. The older v4 adapter consumes motion samples
and blends pose and landing load on the existing skeleton. JATT already
provides the chase camera, harbor haze and reflections, suit materials,
collision and sole placement.

This trip keeps the pinned adapter and the existing local asset checks. It
uses the distinction between walking, flying and inspecting in JATT's own
controls. The room uses the city's existing box batches and illuminated trim.
No new private file, rig, asset route or hash is required. The comparison was
by source inspection. The recordings exercise JATT alone.

## Repeat the checks

```sh
python3 -B -m unittest discover -s tests
node --test tests/*.test.js tests/*.test.mjs
```

For the optional browser check, install `playwright-core` outside the checkout
and use a local Chrome installation. The script starts a disposable loopback
server with synthetic inventory. It stubs all workspace requests. It never
starts the dashboard watcher.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" --ignore-scripts playwright-core
export NODE_PATH="$tools/node_modules"
JATT_DASHBOARD_ONLY=1 node tests/dashboard-trip.cjs
JATT_VULKAN=1 node tests/dashboard-trip.cjs
```

Omit `JATT_VULKAN` on other graphics stacks. The full run needs the verified
local Ascent checkout. To record an uncut trip, install the Playwright FFmpeg
helper with `"$tools/node_modules/.bin/playwright-core" install ffmpeg` and set
`JATT_CAPTURE_DIR` to a private directory outside the repository. The recording
run ends on return to the Tower. The ordinary run also removes a destination
mid-flight, toggles the course and enters a duel.

## Request log

Both routes used one synthetic workspace with a failed diagnostic task. The
touch run used reduced motion and direct selection. The desktop run used the
keyboard and pointer for guided flight. Each run checked the selected profile,
workspace, request order and focus after closing inspection. Reloading restored
the West roof. The log below omits identifiers.

| Phase | Desktop | Touch |
| --- | --- | --- |
| Gameplay through inspection | `[]` | `[]` |
| Deliberate service links | `t3`, `webtop` | `t3`, `webtop` |
| Deliberate editor requests | `vscode`, `vscode-insiders` | `vscode`, `vscode-insiders` |
| Return and reload | `[]` | `[]` |

The fallback checks blocked Ascent imports and disabled WebGL 2 separately.
Both inspected synthetic machines, changed profiles, disconnected and
reconnected without sending actions. Python tests checked service redirects
and rejected stale requests with simulated providers. These checks do not
establish live VM, tunnel or editor behavior.

## Matched flight measurements

Desktop flight reached the display cadence at the median. Some frames still
missed the 16.7 ms budget. Chrome 159 ran headless with Vulkan on an RTX A1000
laptop GPU. Five runs per build and viewport alternated the original `2a01662`
and the new dashboard. Each used a fresh context, one simulated machine in
each profile, the default seed and a loaded armory. Recording was off.

Desktop held climb for 1.5 seconds and forward for 3.3 seconds. Touch used
the Lift button for 1.5 seconds. Both sampled animation callbacks for 4.2
seconds. Every flight gained altitude without HTTP errors or machine actions.
Ready measures Fly to the second animation callback after the initial draw.
Input measures the page's first key or touch event to nonzero speed on the
HUD. Neither measure includes physical display latency.

Values are medians across runs except the worst interval, which is the
largest across all five runs. Times are milliseconds. FPS is the reciprocal
of the median frame interval. Brackets show the minimum and maximum per run.

| View | Ready | FPS | p95 | p99 | Worst | Input |
| --- | --- | --- | --- | --- | --- | --- |
| 1280×800 before | 365 [200,369] | 25.8 [22.4,26.8] | 45.7 [41,121] | 62.3 [45,398] | 398.2 | 129 [122,464] |
| 1280×800 after | 383 [371,426] | 59.9 [59.9,59.9] | 18.7 [17,22] | 26.1 [24,31] | 87.4 | 110 [103,120] |
| 390×844 before | 343 [331,472] | 59.9 [59.9,59.9] | 21.9 [17,36] | 27.3 [17,41] | 90.6 | 19 [15,35] |
| 390×844 after | 347 [328,475] | 59.9 [59.9,60.2] | 16.9 [17,17] | 17.2 [17,19] | 65.4 | 21 [20,22] |

Separate desktop probes removed the blur behind the opaque flight dialog.
Both reached 59.9 FPS. Restoring the blur brought the rate back below 30.
Skipping the 3D draw alone also stayed below 30. The change leaves the
inspection backdrop and render resolution intact. The extra desktop startup
time was about one frame at the median. The test includes layout and shader
setup and cannot isolate that difference. Touch startup and input differences
fell within run variation. Touch used emulation on the same laptop.
