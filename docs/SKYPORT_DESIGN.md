# Skyport design and playtesting

This is the public design record for Work-JATT's workspace experience. The
[launch and control guide](../README.md#yorko-tower) is for players. The
[trip checks](yorko-bay.md) describe workspace identity, permissions and
compatibility. Maintain one decision log here. Keep Ascent's campaign design,
assets, recordings and source in their owner's private project.

## Player contract

1. **One launch.** Use the existing JATT task. Skyport-first starts at Yorko
   Tower with inventory paused. Machines remains a normal dashboard, including
   on browsers without WebGL 2. Entering, walking, closing a menu or arriving
   never launches work or reconnects a service.
2. **Places first.** Places are physical destinations available independently
   of workspace discovery. Always show Yorko Tower, Infinity / Armory,
   Underwater • Submerged Station (Nautilus) and Orbit • Orbital Station
   (Longwing). A missing pack needs a reason and recovery. Workspaces show
   only verified inventory, current profile, identity and live status. Show
   stale state when appropriate; a light cannot certify agent progress.
3. **Two ways there.** Visit now goes straight to the named place. Travel by
   vehicle guides formation and approach. Show manual takeover, cabin access,
   remaining distance, docking, walking, reboarding, return, cancel and resume.
   Offer a choice before replacing an active journey. Describe the milestone
   restored after interruption; don't promise the exact interrupted frame.
4. **Physical route first.** Walk from spawn along the bright trail to Infinity.
   A readable sign and E/touch prompt indicate a real fitting point. Leave
   on foot, take off and board with the same pilot. Preserve separate Work and
   Personal equipment and journey slots. A shared roof never implies a shared
   workspace identity. Revalidate before inspection and again before action.
5. **Provider boundary.** Connected flight uses one verified player's physics,
   camera, pose, jets, equipment and vehicles throughout. Fourteen appearance
   profiles use two base rigs. Finishes and modules are independent choices.
   The dashboard owns UI, storage, local audio, tools and live identity checks.
   Scene code runs in a restricted worker with pinned, exact resources. Unknown
   revisions cannot authorize new code. Standalone has a civilian, flight,
   the public map and workspace access. Label compatibility controls explicitly.
6. **Lightweight pause.** M, Start/Menu or Menu pauses only local play. Show
   the current pilot and place, Resume, Places, Tower, Armory, Radio when
   available, Controls / Settings, Debug and Back to Machines. Keep Destinations
   directly accessible. T goes to the same local tape. Escape or B goes back
   one level; B in ordinary flight retains its suit action. Focus returns to
   play without replaying held input. No title screen, campaign or manual save
   manager. Keep machine actions outside controller navigation.
7. **Accessibility.** Keep keyboard, touch and controller paths discoverable,
   focus visible, important cues in text as well as colour, and narrow or
   short panels scrollable. Respect reduced motion. Provide a dashboard route
   independent of 3D. Never capture gameplay keys on Machines or other pages.

## First regression: a new player can find the submarine

**Unassisted human checklist.** Use a fresh disposable profile, zero machines,
seed 6327 and the connected build. Give only the goal: “Explore the underwater
station and come back.” Give no route, key hints, onboarding or debug access.

- [ ] Record the first action, time to find Underwater, wrong turns and the
  exact text the player relied on. Did they try to load a machine?
- [ ] Can they choose Nautilus, board, tell that they dove, dock, walk to a
  side window, reboard and return without intervention? Check their equipment.
- [ ] Ask them to find orbit and the fitting station. Ask what Visit and Travel
  do. Write down confusion verbatim before suggesting a solution.
- [ ] Repeat with touch or controller. Note inaccessible prompts and accidental
  actions. Record help given as intervention, never an unassisted pass.

**Automated checklist.** Run the regression commands below. Start with no
workspaces. Check Places order, missing-content guidance and the action log.
During a dive open M, verify a stationary clock, enter Radio and back out,
resume, and confirm the fitted profile. Exercise Start, D-pad, A, B, tap Menu,
keyboard Escape, then Back to Machines. Check no workspace request, no stuck
stick or boost, and no accidental reload. Repeat offline. Automated completion
does not measure how a first-time player discovers a route.

## Turn feedback into an experiment

1. Capture the player's words or the reference frame/time range **privately**.
   Name a precise property: e.g. “sluggish” might mean time from opposite bank
   input to the first roll sign change. Describe the observed problem separately
   from the proposed fix. Define success in terms the player can see or feel.
2. Play the shortest relevant interaction immediately. Fix seed, start pose,
   equipment, light, viewport, input timing, hardware and provider build. Keep
   an uncut baseline and a still. Record frame interval and the key metric.
3. For uncertainty, prototype two or three independent alternatives cheaply.
   For bank reversal try roll response alone, then camera follow lag alone.
   Replay the same turn. Compare the pilot and horizon separately. Don't
   combine knobs until a comparison isolates the cause. Keep the baseline
   if no candidate improves the target without a new regression.
4. F5 opens live tuning in focused play. A selects baseline; B restores the
   trial. Adjust one field, close, repeat the action and mark feedback. Record
   both preset and trace. Revert all and verify the reference again. The first
   edit isolates this visit from progress writes through exit, even after
   reset. God mode is an explicit, flagged experiment, excluded from presets.
   Lighting and collision/interaction overlays are host aids. Export is local
   and opt-in. Keep notes anonymous. Never paste a private trace into Git.
5. Repeat the winning case with a person. Add the correction to the checklist
   or a deterministic test. Update this log at completion. Leave an unverified
   proposal labelled as such.

Use this record for each decision: **date and build; observation and evidence;
term and metric; intended outcome; A/B/C with reasons for rejection; change;
seed and inputs; expected and actual result; before/after proof location held
privately; frame-time impact; outstanding checks.**

## Repeating the checks

```sh
python3 -B -m unittest discover -s tests
node --test tests/*.test.js tests/*.test.mjs
node tests/skyport-boost.cjs
JATT_TEST_CONNECTED=1 node tests/skyport-boost.cjs
node tests/skyport-playtest.cjs
JATT_TEST_CONNECTED=1 node tests/skyport-playtest.cjs
JATT_TEST_CONNECTED=1 JATT_TEST_HELM=1 node tests/skyport-playtest.cjs
JATT_TEST_CONNECTED=1 JATT_TEST_VOYAGE=1 node tests/skyport-playtest.cjs
JATT_TEST_CONNECTED=1 JATT_TEST_MISSING=1 node tests/skyport-playtest.cjs
```

The browser checks use an existing external `playwright-core`, Chrome and
disposable loopback fixtures. The connected pass needs a compatible local pack
and selected Ascent root. `JATT_VULKAN=1` selects Vulkan. `JATT_CAPTURE_DIR`
must point outside the checkout. Store proof privately. Recheck cleanup.
`JATT_TEST_VOYAGE` includes the guided dive, cabin, gallery walk and return.
`JATT_TEST_HELM` checks assisted travel, manual steering and release from
the Nautilus helm and the Longwing cabin, with no workspace inventory.
`JATT_TEST_MISSING` interrupts a required player download to check recovery.

### Connected boost dependency

`runtime-debug-v1` (`d56f80b57bc5`) owns connected acceleration, release,
collision steps, pose and exhaust. It predates the progressive flight in
Ascent `c5d9fee83283d65fa15905f5848e21b9187eefb1`. The installed pack still
reaches about 346 m/s in two seconds. Changing the selected game folder or
the F5 multiplier cannot reproduce the newer acceleration and glide.

Connected parity requires a separately versioned, approved private export
of that flight revision with the Skyport `createPlayer` interface, map and
collision callbacks, both rigs, vehicles, native effects, thrust and bridge
telemetry, and `debug` schema intact. Supply the flat v1 manifest with
`player.js` as entry, byte counts and SHA-256 for every payload, an independently
reviewed manifest SHA-256 and matching baseline and tuned replay fixtures.
Pin the new digest ahead of the existing fallbacks in `scripts/jatt_runtime.py`
only after review. Compare worker and provider on the same map, check both
Shift keys, high-speed contacts, equipment and journeys, and retain the old
pins. Never load an unverified checkout into the scene worker.

## Decisions and dated evidence

- **2026-12-31 · helm and suit return.** With the connected `d56f80b57bc5`
  player, a half-second right arrow at the helm turned the view about 39°
  while the vehicle kept its heading. Thrust release preserved drift. Map
  seated arrows to turn and lift controls, retain drag for looking around,
  and show the brake and suit return controls. Cabin movement must not cancel
  guidance. A private browser run covered boarding a guided Nautilus, walking,
  sitting, taking over, braking and releasing, plus returning directly from a
  manually formed Longwing cabin. Check physical controllers and manual helm
  feel with a pilot before judging usability.
- **2026-12-31 · boost.** Seed 6327, default tuning, Space for 0.5 s, settle
  for 1 s, then W with either Shift. At 1, 4 and 8 s the standalone light rig
  went from 83 / 85 / 85 to 23 / 220 / 688 m/s. Reference free flight measured
  22 / 218 / 685 m/s. Limit forward acceleration, retain steering and active
  braking, and shorten collision steps as speed rises. Check thrust as well
  as speed: the plumes should contract during a fast glide. Connected captures
  show the native boots joining; clear the generic hint during that burn.
  Both hosts use local Web Audio driven by flight telemetry. In Chrome at
  864 × 512, each boost check measured over 1,000 more bright pixels below
  the boots than during release. Both checks detected audio during thrust
  and verified pause and mute with speaker output disabled. Captures and
  traces stay private. Fixed-clock checks do not measure frame time or human
  impressions of handling or sound.
- **2026-12-31 · Connect Ascent.** The T3 task uses the existing folder verifier
  and shared local preference. Picker acceptance in an isolated home directory
  reported the verified player and tower. Cancel, a missing folder and failed
  verification preserve the choice. Selecting the folder never restarts JATT
  or changes the content pins. The live T3 launch bar was not exercised.
- **2026-12-31 · missing machines.** A Devsy workspace record can outlive its
  Harvester VM. A synthetic inventory check covers a stopped VM, an unavailable
  provider lookup, confirmed absence and reappearance. Only confirmed absence
  removes the card and destination on a successful inventory refresh. Keep
  launch records intact. The browser regression checks both lists, closes
  inspection on removal and verifies a failed refresh preserves roof assignments.
- **2026-12-31 · player continuity.** The old harbor controller felt different
  from the reference. Key remapping preserved that difference; separate fitting
  and travel players broke continuity. Chose the shared controller with host map
  callbacks. Replayed the native 431 samples, then compared the browser worker
  with a simulation on the identical bay map. The two roofs have different
  datums and edges; compare like geometry. A local capture covers the walk,
  fitting, boost, dive, docking, gallery, return and orbit visit. Synthetic
  inventory only. This is an automated observation.
- **2026-12-31 · navigation.** A workspace-only list hid travel from a new
  profile. A tower-only shortcut required knowing where to look. Chose Places
  first with always-visible Destinations plus a compact pause list. Keep tuning
  out of the travel flow. The original radio's ordered rows and explicit
  selection inspired the hierarchy. Public UI is drawn by Work-JATT.
- **2026-12-31 · tuning.** Connected and civilian browser runs measured the
  camera offset at rest: 54.5° → 79.4° and 51° → 76° respectively. A returned
  within 2° in each case. Pausing, touch, synthetic controller input, malformed
  JSON rejection, marker download and isolated progress passed. Zero machine
  actions. No gameplay defaults changed. Human discovery and long-session
  performance remain open checks.
- **2026-12-31 · pause placement.** On one frozen 1120 × 720 Tower 3 frame
  (seed 6327, Mark 85, default camera), compare the same 374 px menu at centre,
  right and left. Centre covered the pilot, right covered the entrance. Left
  cleared both rectangles, so use it on desktop. Centre on narrow screens
  where the panel needs the width. All three kept the simulation clock still.
  Median browser animation interval was 16.7 ms over 60 samples per position;
  p95 was 16.7–16.8 ms. These measure paused UI only. Keep the three stills
  and timing record private. Recheck after changes to spawn framing or width.
- **2026-12-31 · Tower 3.0.0.** Follow the cyan line through the permanently
  open door to the station. Approach and retreat to check that the shells
  reverse. The displays and fabricator expose the player's actual module and
  finish controls. The objects on the display stands stay in place. The lift
  moves 104.4 m to the quay. An initial ride showed a wall; turning toward the
  glazing exposed the bay during the same ride. Verify the rider stays on foot
  throughout, then walk to the post and choose Underwater. The launch starts
  outside the bay mouth. The cabin workbench uses the connected player and
  retains the fan during that visit; its current loadout omits it on reload.
