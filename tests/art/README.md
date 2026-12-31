# Landing beacon study

From the Work-JATT root run `python3 -B tests/art/preview.py`, open the
printed loopback URL and use the browser's **Save image as** on the canvas.
Keep one copy before editing and one after a reload. Stop with Ctrl+C.
The two 640 × 640 views use the same 42° lens, target (0, .42, 0) and
direction (.45, .32, 1), at distances of 1.5 m and 12 m. Lighting is fixed:
a warm directional light from (3, 5, 2) and cool hemispheric fill. The page
shows draw calls and triangles per view, excluding the floor. No game or
private assets are required.

## Prompt

> Edit only `tests/art/beacon.js`. Design one original civilian rooftop landing
> beacon for Skyport. Keep `beacon(T)` returning a Three.js Group. Use metres,
> +Y up and +Z forward. Centre the flange at (0,0,0), exactly on the deck.
> Fit a 0.60 m diameter × 0.84 m high envelope. Make the silhouette and steady
> turquoise signal legible from 12 m. At 1.5 m show how the lens guard, seals
> and fasteners fit together. Use graphite, satin metal, safety orange and a
> luminous lens, at most four materials, 12 draw calls and 4,000 triangles.
> Use only procedural geometry and the supplied local Three.js instance.
> No textures, external inputs, extra lights, animation or postprocessing.
> Keep the fixture cameras, lights and renderer fixed. Compare the two views
> before and after and report measured counts and any tradeoffs.
