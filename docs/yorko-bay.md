# Skyport trip checks in Yorko Bay

See [Skyport design and playtesting](SKYPORT_DESIGN.md) for current connected
gameplay, the zero-machine regression and the decision log. The local comparison
below documents the earlier compatibility route.

The [Tower controls](../README.md#yorko-tower) cover both routes. The
dashboard owns every machine action. The 3D view gets roof assignments,
status labels and a way to open the same inspection dialog as the dashboard.

## Where the boundary sits

* The launch form selects the profile. The event stream and status responses
  carry revisions. Older responses cannot replace newer inventory. The server
  lists only workspaces that match a saved launch record. It derives an opaque
  identifier from the profile and verified identity. Names alone cannot keep
  a panel open after replacement.
* When Harvester confirms a VM is absent, the server omits the workspace from
  Machines and Skyport. Stopped VMs remain visible. A failed VM lookup shows
  Unknown. These checks leave Devsy and the saved launch record unchanged.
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

## Earlier local Ascent comparison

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

Omit `JATT_VULKAN` on other graphics stacks. The full run works with either
pilot provider. To record an uncut trip, install the Playwright FFmpeg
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

The fallback checks disabled Ascent availability and WebGL 2 separately.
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

## West streaming checks

Run `node tests/skyport-trip.cjs` with the same Chrome setup. A private
`JATT_CAPTURE_DIR` records the uninterrupted desktop trip instead of running
the interruption and touch cases. The script logs module requests, actions
and `skyport:stream` events. Event counts cover the arch and room subtrees;
geometries and textures are renderer-wide. No identifiers are in the events.

* Tower: no West requests. A closing velocity toward a verified destination
  extends the 65 m approach to at most 320 m. Only the landing module loads.
  Turning away during a delayed response gave `approach`, `approach-cancel`,
  `approach-discard` with zero objects. Nearby detail stays until 95 m.
* Enter: the first explicit entry requested the interior module. The next
  entry reused the module but built a fresh room. Reload fetched both modules
  again and retained the briefing layout. Nodes went 0 → 22 → 42 → 22 → 0
  through approach, entry, exit and return. Module code stays cached for the
  page lifetime. Cancelling invalidates pending work; it cannot stop bytes
  already in flight.
* A simulated 503 kept the pilot on the roof. Cancelling and immediately
  retrying the delayed replacement discarded the old result and built one
  room. Changing profile disposed it and opened a fresh studio on the other
  profile. Replacing the identity there disposed that room too. No machine
  requests occurred in these trips.

Three alternating runs per build used the desktop setup above, a fresh
context and guided flight from Tower to West, without recording. Compared
with `d82aeba`, median FPS held at 59.9 and p95 at 16.9 ms. Median p99
rose from 17.1 to 19.9 ms. Worst interval fell from 50.5 to 42.7 ms.
Cold entry took 27–75 ms from the entry event to the first room render.

A separate ten-trip session alternated layouts, checked each restoration
and collected garbage after each return. First entry took 64 ms, then
7–15 ms (median 9). One flight frame exceeded 50 ms (54 ms); the longest
interval across entry, layout change and exit was 21.9 ms. Every return
had 32 geometries, 16 textures, 691 DOM nodes and 164 listeners. Used JS
heap rose from 11.82 to 12.32 MiB. The sample cannot establish a long-term
plateau or measure driver memory. GPU resource counts vary with the loaded
scene, so compare returns within the same session.

## Pilot providers

`node tests/skyport-avatars.cjs` uses a temporary game root and a disposable
browser profile. It requires both civilian palettes to render, with no private
requests for a missing or invalid root. To exercise connection, disconnection,
reconnection and a missing model during load, set `JATT_ASCENT_ROOT` to a
verified game directory. To compare all 14 connected selections in their four
loadout states, also set `JATT_BASELINE` to a clean checkout of `d82aeba`.
Use the same browser and graphics backend for both. The test reads the actual
turntable pixels in reduced motion. Static views cannot establish animation
or timing equivalence.

The provider supplies a root and `pose(name, profile, options)` returning
core, feet, hands and palm anchors. The connected adapter supplies optional
flight simulation for flyouts and duels. The harbor owns collision, camera,
travel and streaming in both modes. See the separate [landing beacon
fixture](../tests/art/README.md) for fixed-camera prop comparisons.
