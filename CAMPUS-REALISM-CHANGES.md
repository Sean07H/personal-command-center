# Campus Explorer Realism Update

## Scope

The original archive has no unbundled explorer source. Its existing bundle was searched for specific renderer, environment, material and quality-tier hooks, not rewritten or replaced.

Only two original files changed: `campus-explorer.js` and `sw.js`. All other original files, including `campus-explorer.html`, its Content Security Policy, the stylesheet, campus data, controls, route handoff and shortcuts, remain byte-for-byte identical.

The bundle has three small runtime hooks: load the enhancement module after scene initialization, route scene rendering through it, and include the effects in the existing screenshot method. Explicit ESM exports expose existing three.js bindings to the local add-ons. The new application code is readable in `campus-realism.js` and `campus-water.js`.

## Changes, In Requested Order

1. Sky reflections: glass, ponds and streams use the existing PMREM sky texture with material-specific intensities. Other materials retain the scene's original approximately 0.01-0.024 intensity. In r187, assigning an explicit material environment map is necessary for material-level intensity to take effect.
2. Ambient occlusion: reduced-resolution GTAO uses the main scene's resolved depth, including alpha-tested trees. Normals are reconstructed from depth, avoiding an additional geometry pass and opaque tree-billboard silhouettes.
3. Surfaces: distinct brick, stone, glass, roof and pavement roughness. Roughness and bump detail reuse the existing facade/window recess atlas, roof textures, pavement textures and terrain detail map. Glass remains dielectric rather than being treated as polished metal. Extra micro-bump detail is disabled on low.
4. Night lighting: windows and lamp heads emit HDR light into a night-only bloom pass with a luminance threshold of 1.8 and restrained strength. No daytime bloom. No additional point-light arrays.
5. Shadows: version-matched CSM, with two 1024 maps on medium and three 2048 maps on high, faded transitions and tighter bias. Terrain and tree-wind shader hooks are chained, not overwritten. The original sun is excluded while cascades render, and disabling shadows does not multiply sunlight.
6. Pond reflections: real mirrored cameras and oblique clip planes on Theta Pond and three other sufficiently large water polygons. The original water triangles faced downward despite upward normals; 76 triangle windings are corrected at runtime so water and reflections are actually visible. High only, 768-pixel targets, at most one visible pond capture at a time, no recursive water rendering, and an 80 ms refresh limit. Other water keeps sky reflections. Captures suspend if adaptive resolution drops below 70%.
7. Atmosphere and trees: lighter clear-weather distance haze using the existing FogExp2 path; cloudy, rain and fog modes remain distinct. Position-seeded tree size/aspect variation and four related foliage palettes preserve locations, instancing, seasonal tint, wind and culling bounds.
8. Grading: a very small white-balance/saturation adjustment after lighting effects. Existing ACES tone mapping and sRGB conversion are applied exactly once, in OutputPass. The low-tier direct rendering path retains its original ACES mapping.

## Quality And Anti-Aliasing

| Effect | Low | Medium | High |
| --- | --- | --- | --- |
| Selective sky reflections, surface roughness, haze, tree variation | Yes | Yes | Yes |
| Additional micro-bump detail | Off | On | On |
| Reduced-resolution GTAO | Off | 45% | 55% |
| Night-only bloom and subtle grade | Off | On | On |
| Cascaded shadows | Original single shadow | 2 x 1024 | 3 x 2048 |
| Planar reflections | Off | Off | One visible pond at a time |
| Post-processing AA | Original rendering path | Up to 2x MSAA, otherwise FXAA | Up to 4x MSAA, otherwise FXAA |

MSAA support is checked for the actual half-float render-target format. The software test GPU offered 4x but not 2x, so both high-tier MSAA and the medium-tier FXAA fallback were exercised. Existing automatic quality selection, adaptive pixel ratio, tree distance culling and idle rendering remain intact.

## Engine And CSP

`campus-three.js` is a facade over the original bundled three.js r187, not a second engine. `campus-three-addons.js` contains only add-ons from exactly `three@0.187.0`, built with every core import externalized to that facade. The build manifest confirmed zero `three/src` or `three/build` modules in the add-on bundle. Two small r187 classes absent from the original tree-shaken build, Timer and MeshNormalMaterial, are included in `campus-three-compat.js`; the latter extends the original Material and uses its Vector2. The MIT license is included.

All scripts are same-origin files. No CDN, import map, inline script, eval or CSP relaxation is needed.

## Cache Update

The service-worker cache is now `command-center-v58-campus-realism-r187`. All new runtime modules and the three.js license are precached. Existing fetch/push/notification behavior is otherwise unchanged.

Deploy the complete archive, not just the modified bundle. The new modules must be present alongside it.

## Actually Tested

- Each of the eight requested steps had its own browser checkpoint before the next step. The final suite reran all rendering checks after the water-winding correction.
- Headless Chromium with WebGL2/SwiftShader, all three quality tiers, daylight and night, clear/cloudy/rain/fog weather, repeated quality switches and resize.
- GPU readback: spatially varying AO; nonzero, sparse night bloom; populated cascade maps; and a nonconstant planar-reflection target with a mirrored camera and oblique projection.
- Onscreen pond comparison with the reflection surface enabled/disabled: 23,986 changed pixels in the final test view. This check caught the original downward water winding; offscreen rendering alone was not accepted as proof.
- The grading on/off comparison changed color channels by approximately 0.45/255 on average. Renderer toneMapping remained ACES and the effects chain contained one OutputPass.
- Terrain detail and tree-wind uniforms survived CSM integration; original engine object identity was verified; 1,639 buildings and 11,245 trees remained.
- UI search and selection, Aerial/Walk/Fly/Tour, walking and driving routes, vector/satellite/realistic ground, four seasons, tree/building layer toggles, the shadow toggle, the time slider, saved places, PNG screenshots and mocked geolocation.
- Emulated Android/touch at 390 x 844 and 844 x 390 with device pixel ratio 3: low selected automatically, expensive effects absent, movement and time controls functional, camera aspect updated on rotation, no horizontal overflow.
- Real v57-to-v58 service-worker activation: old cache removed, new modules precached, followed by a successful offline explorer reload.
- No JavaScript, shader or CSP errors in the rendering suite; no JavaScript errors or multiple-engine warnings in the feature regression suite. The explorer HTML/CSP and all unrelated original files were byte-compared with the input archive.
- The React/Vite preview passed `npm run build`. The supplied ZIP itself is a static GitHub Pages deployment and does not require that preview wrapper.

Raw checkpoint and regression results are in `campus-realism-test-report.json`.

## Limits

Tests used software rendering and mobile emulation, not physical phones. Real-device frame rates, Safari/iOS and Firefox are not verified. Geolocation was mocked; real GPS permissions, backend integrations and unrelated Command Center workflows were not exercised. Their original implementation files are unchanged. Planar reflections deliberately do not capture every pond simultaneously.