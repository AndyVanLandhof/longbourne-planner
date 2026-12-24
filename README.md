# Longbourne Pool House Planner

A to-scale planner for the ground floor of the Longbourne pool house, shared between Andy and Anna.

Live: https://longbourne-planner.vercel.app (passcode protected)

## What's here

| Path | What it does |
| --- | --- |
| `index.html` | The plan editor, catalogue, saved designs and editable 3D view. The 3D tab loads three.js r128 from cdnjs on demand. |
| `photo/` | Photo Realistic View, with spring illustrations and a separate read-only model of the property. The model and its own Three.js bundle load on demand. |
| `api/photo.js` | Passcode-protected access to the viewing key, stored separately from saved designs. |
| `api/data.js` | `GET` returns every saved design and every custom item. |
| `api/designs.js` | `PUT ?id=` saves a design, `DELETE ?id=` removes one. |
| `api/catalog.js` | Same for custom item types ("My items"). |
| `api/textures.js` | Finishes. `PUT ?id=` saves a finish (an uploaded image is stored as its own blob), `DELETE ?id=` removes it, `GET ?id=` returns the image. |
| `api/_store.js` | Storage helpers on Vercel Blob. Keeps the last 20 versions of each design; deletes are soft. |
| `api/app.js` | Legacy: served the page from Blob before this repo existed. Not used now that `index.html` is served directly. |

## 3D view

The 3D tab builds a model from the current design: shell walls with the approved door and window openings, the hall's clipped-gable roof (eaves 2.45 m, 4.2 m across the middle, ridge 7.23 m, read off 5702-PH-A-201/202 T2), the stair void, user walls at 2.4 m, and every item at a typical height. Each item's height can be changed in the inspector, and custom items have a height field.

## Finishes

Twelve built-in finishes are drawn procedurally in the browser (oak, walnut, limestone flags, concrete, terrazzo, tiles, plaster, sandstone, brick, cladding, carpet). Uploaded photos are shrunk to 1024 px JPEGs in the browser before saving. A design stores its defaults in `finishes` (`floor`, `wallsIn`, `wallsOut`, `walls`); a zone can override the floor (`floor`) and a drawn wall its finish (`finish`).

## Photo Realistic View

Open `/#photo` and sign in. On first use, select the original BIMx export dated 1 August 2025 or use the private activation link. The browser can derive the key from the file without uploading the file. The planner saves a sealed copy of the key in Blob for other signed-in devices. Keep activation links private. Their fragments contain the key to the encrypted assets. The ordinary `/#photo` link is safe to bookmark.

**Live 3D** opens on an aerial view with the owners’ Option A interior in the August 2025 shell. The walkthrough is a fixed interpretation of the supplied plan and room illustrations. Changes in the editable Plan and 3D tabs stay separate. The original BIMx file stays intact.

Choose **Interiors**, then **Walk here**, or select a destination under **Option A · Walk** in Live 3D. Bookmark [the sitting room](https://longbourne-planner.vercel.app/#photo/walk-sitting), [the golf simulator](https://longbourne-planner.vercel.app/#photo/walk-golf) or [the spa](https://longbourne-planner.vercel.app/#photo/walk-spa). All eight rooms use the same scene and eye-level controls.

The viewer hides the old changing-room partitions, sanitaryware and pool fittings, spans the former pool with a floor, and models a recessed spa beside new full-height glazing. The glass, stair guard, pool depth, door openings, furnishings, lighting and planting are illustrative. The geometry does not establish structural feasibility, club clearance or building regulation compliance. The indoor light uses estimated sky visibility and fixed spotlights, and the water reflection approximates the window. For the masonry, tiles, wood and furnishings the viewer samples small areas of the protected Spring illustrations in memory. The simulator displays a static fairway from the golf illustration.

The **Quality** menu beside the viewpoint keeps the same camera, finish and model as you switch. Open the West lawn in [Standard](https://longbourne-planner.vercel.app/#photo/standard), [High](https://longbourne-planner.vercel.app/#photo/high) or [Ultra](https://longbourne-planner.vercel.app/#photo/ultra) to compare it with the [Spring illustration](https://longbourne-planner.vercel.app/#photo/lawn).

- **Standard** uses simpler finishes and is the default for touch devices and less powerful computers.
- **High** adds spring lighting, more detailed planting, glazing, roof trim, weathered masonry and furnishings under the loggia. This is the usual desktop setting.
- **Ultra** uses lower afternoon sunlight, a filmic tone curve, stronger window reflections, weathered finishes and a striped west lawn even while moving. Stop for a moment to see eight samples of the view and the afternoon sun blended together, with extra contact shading. Moving again interrupts refinement. Plan, elevations and cuts stay single-pass. Ultra needs WebGL 2 with floating-point colour buffers. All rendering runs locally in the browser.

- **[Photoreal trial](https://longbourne-planner.vercel.app/#photo/photoreal)** opens the sitting room. It keeps the Ultra lighting while navigating. Pause in the sitting room or study for 64 samples of diffuse path tracing. The viewer builds a local triangle index for the room, samples the two main daylight openings and follows two indirect bounces. It filters light separately from surface detail. The base render supplies primary visibility, glass, metal highlights, exterior scenery and small lamps. This is a hybrid preview with approximate aperture intensities and secondary material colours. Moving the camera cancels the current pass. Elsewhere the viewer uses Ultra. Switch back to Ultra at the same viewpoint to compare. Requires WebGL 2 and floating-point colour buffers.

- **[Studio trial](https://longbourne-planner.vercel.app/#photo/studio)** opens the sitting room and library. Walk towards the [study](https://longbourne-planner.vercel.app/#photo/studio-study) to see the changing light at the west doors. Studio combines a precomputed Blender Cycles daylight field with the live shadows, glazing and highlights. It adds upholstered seat and back cushions, a patterned rug, oak joinery and bookcase detail. Switch between Studio and Ultra in **Quality** to compare from the same position.
- Outside, try the [west lawn](https://longbourne-planner.vercel.app/#photo/studio-lawn), [barn and loggia](https://longbourne-planner.vercel.app/#photo/studio-garden) and [pool terrace](https://longbourne-planner.vercel.app/#photo/studio-poolwest). Studio uses lower afternoon sun, more varied turf and curved sprays of foliage on the oak, elm and beech trees. Near the pool a second camera reflects the actual surroundings into the rippled water. Distant views retain the cheaper water shader.

The Studio lighting is fixed to Option A and an approximate room envelope. Only the library and study have baked indirect light. Changes to the editable plan do not update it. The browser downloads about 0.5 MB of compressed lighting on first use. To regenerate after changing the furniture, install the project dependencies and run `blender -b -t 4 --python-exit-code 1 -P scripts/bake-library.py` from the repository root (tested with Blender 4.3). This writes `photo/library-light.bin` using the procedural furniture and window openings. The bake needs no private model or photographs. Commit the resulting lighting with the geometry change. Vercel only needs the regular build.

Choose **Barn & loggia** or **Barn doors** and switch between **Brick & flint** and **Wood Built** at the top of Live 3D. On narrow screens, use the finish menu. The timber option shows weathered brown horizontal featheredge boards and oak trim. In High and Ultra the loggia keeps the house brick with either barn finish. Standard retains the original timber or flint treatment on the loggia. You can change finishes from any camera position, including while walking. The choice stays local to the open viewer. The three Spring views are fixed illustrations.

- **Orbit** by dragging. Shift-drag pans, scrolling zooms and double-clicking sets a new centre of rotation. Click once to inspect an element.
- **Walk** from the aerial view to start on the lawn. Use the arrow keys or WASD to move relative to the direction you are facing. Slide two fingers on the trackpad or drag to look around. With natural scrolling on a Mac, slide right to look right. On a numeric keypad, 4 and 6 turn left and right, and 8 and 2 look up and down. The editable 3D tab uses the same controls.
- Live 3D also has **Walk** and **Look** pads. You can use both at once. Double-click a point to move towards it. Eye height is 1.65 m above the floor or estimated ground surface. The camera follows the lawn, drive and terrace steps and can pass through walls and gates.
- **Fly** to move in the direction you are looking. Use E to rise and Q to descend, or use the up and down buttons by Reset. Hold Shift to travel faster in Walk or Fly.
- Pick a viewpoint in the top right to jump straight to the loggia, inside the barn or to a plan or elevation. Try Plan with Cut above at 1.50 m. Escape closes element details or returns to Orbit. Reset restores the aerial view and default visibility.

For the existing house, choose **East entrance**, **From the drive**, **South terrace** or **Cottage & garages**. The architect supplied plain context walls in those areas. **House details** adds the entrances, windows, joinery and roof details estimated from photographs. These are exterior visualisations only. Switch them off to inspect the original walls. For a closer view, choose **West bay windows** or **French doors**. House details also shows gathered curtains and Roman blinds set back from the glass. The room glimpses and fabric are simulated within the windows because the existing house is a shell in the BIMx export. The proposed barn glazing remains transparent.

**Landscape** adds the garden, drive and surrounding countryside. The oak, elm and beech specimens have illustrative locations, with lighter foliage clusters for the distant woodland. The glass reflects a panorama captured from that landscape when the model opens. Reflections change with your viewing angle, with approximate positions for nearby objects. Both overlays hide in Plan and when cutting the model. These settings are local to the viewer and never change a saved design.

Choose **East car park** for the dark grey Range Rover Velar, black Porsche Macan GTS, silver Land Rover Discovery and cream MINI Cooper. **Poodle on terrace** looks back at the seated black poodle facing west. Click a car or the dog to identify it, or double-click to focus on it. The models are illustrative and the plates show model names.

**[Library north window](https://longbourne-planner.vercel.app/#photo/northwindow)** looks onto a draped marble [Aphrodite](https://longbourne-planner.vercel.app/#photo/aphrodite) with an apple. Landscape mode replaces the original reflecting basin, edging and pedestal with lawn.

**[Walled pool garden](https://longbourne-planner.vercel.app/#photo/studio-pool)** looks over the east–west pool. **[Pool wall from barn doors](https://longbourne-planner.vercel.app/#photo/studio-barnpool)** looks towards the main entrance. The south wall uses the house brick and measures 8 ft (2.44 m) from the raised terrace to the coping. **[Pool garden arch](https://longbourne-planner.vercel.app/#photo/studio-poolarch)** faces the original 2.15 m steps, with a smaller matching arch over the 1 m side flight. **[West across the pool](https://longbourne-planner.vercel.app/#photo/studio-poolwest)** looks across the low western hedge to the fields. **[Walk by the pool](https://longbourne-planner.vercel.app/#photo/poolside)** starts beside the shallow steps.

The north wall's outer face follows the marked domestic curtilage, estimated from the yellow annotation at roughly 2.9 pixels per metre with the main roof as reference. The changing pavilion and rising bank follow that wall. The pool stays in its original position and the straight east wall meets the deer fence. The line is illustrative and needs confirmation against a boundary survey before construction. The proposed 15 × 5 m pool, board and changing pavilion are illustrative. A pool specialist must verify the diving envelope, depths and clearances before construction. Landscape mode returns the north-east plots to pasture and shows cream gravel on the drive, parking court and west terrace. Turn Landscape off to inspect the original plots.

**Down the drive** starts in Walk mode at the edge of the forecourt. Press ↑ to walk towards the lane. The model uses an estimated 1 in 30 fall, about 1.3 m in total. **Entrance gates** looks back towards the house. **Front lawn** looks towards the roadside hedge and the curved 12 ft hedge screening the neighbouring cottage. **Garden willow** shows the weeping willow on the lower lawn south of the house. Its height and position are estimates.

**Fence route** shows the two runs marked on the aerial in yellow, with north at the top. The west lawn opens onto pasture, with the 6 ft netting at the far field edge. The second run follows the copse and turns towards the cottage. The line beside the proposed barn follows the grass side of the retaining walls to clear the rear doors. The gaps between the marked runs are open. Choose **Deer fence** for a close view of the wire and posts, or **West fields** to look back across the grass. The route is illustrative and unsuitable for setting out works.

Under **Surrounding countryside**, choose **Valley overhead** for the north-up view from the western hollow to the wooded Hangers. **Site overhead** shows the property at a closer scale. **Wider setting**, **West fields**, **Hedged lane** and **Lythe Hanger** show the countryside in perspective. These views switch on Landscape and clear any cut. Double-click the fields to orbit a different spot or walk towards it.

Choose **Lythe Lane to the farm** to look along the straight approach from the house. At Lythe Farm the hedges end and the lane narrows into an unpaved path winding towards the woodland. **Path to the Hangers** starts a walk uphill from the farm. The junction and path width are estimated from the maps and the owner's description.

The landscape is illustrative. The close aerial and model fix the garden and drive, with a 10° initial west slope. Beyond the property the terrain blends into hand-interpolated map contours. The assumed house level is 112 m above sea level. Due north the wooded face rises from roughly 130 m to 222 m, with its crest about 780 m away. The house axes are rotated about 33° from map north. The contour image scale of about 1.2 m per pixel is estimated from the house, lane and Home Copse. Heights, stream corridors, field edges and tree cover are approximate. Use a site survey for design levels. Run `node --test` to check the orientation, levels and walking surface.

**Spring views** shows three AI illustrations based on views rendered from the August 2025 BIMx model. The west gable spans 9.32 m and the ridge reaches 7.283 m. The three-bay loggia spans 12.054 m and starts 4.701 m behind the gable. In these illustrations the loggia matches the red brick of the house and the barn retains its flint panels. Use the model for measurements. **Explore this view in 3D** opens the corresponding camera in the model. The ambient lighting in Live 3D uses Poly Haven's [Immenstadter Horn](https://polyhaven.com/a/immenstadter_horn) HDR panorama (CC0).

**Interiors** follows the owners’ Option A screenshots. Choose **Room plan** to select an area, or use the room menu and arrows. The eight fixed illustrations show the sitting room and study, glazed link and stair, ground-floor golf simulator, spa pool, kitchenette, shower and WC, and covered loggia. Both spa angles show a recessed pool with an infinity edge along the glazing. These are design proposals. Changes in the editor and Live 3D do not affect them.

Bookmark individual views with the ordinary signed-in URL, e.g. `/#photo/spa`, `/#photo/kitchenette` or `/#photo/lawn`. These open the requested image without loading the 3D model. The model requires a current browser with WebGL 2 and gzip DecompressionStream support.

### Replacing images

The repository holds AES-GCM encrypted copies of the illustrations and packed model. Keep original files and keys outside the checkout. Name each WebP after its entry in `photo/scenes.js`.

- To replace selected images using the installed model’s original BIMx file, run `node scripts/pack-photo.mjs /path/original.bimx --views /path/spa.webp /path/kitchenette.webp`.
- To install a new export, supply every image with `node scripts/pack-photo.mjs /path/original.bimx /path/model.glb /path/garden.webp /path/lawn.webp /path/doorway.webp /path/rooms/*.webp`. The GLB must have embedded textures and retain the BIMx element extras and scene coordinates.

## Data

Designs and custom items live in the project's Vercel Blob store, not in this repo, so deploying code never touches saved work.

## Settings (Vercel environment variables)

- `APP_PASSCODE`: the shared passcode everyone types to open the planner.
- `ADMIN_KEY`: authenticates the legacy upload route and protects the stored viewing key. If unset, the viewing key is protected with `APP_PASSCODE`. Rotating the wrapping secret requires unlocking the views again.
- `BLOB_STORE_ID`: set automatically when the Blob store was connected.

## Shell geometry

Traced from Stedman Blower drawing 5702-PH-A-102 rev T2 at 1:50. Coordinates are in millimetres with the origin at grid A / grid 1 and y running south. The hall's clear width (8,168 mm) matches the drawing. Treat faces as accurate to about ±100 mm.

## Making changes

Run `npm ci` then `npm run build`. The build copies the planner and sealed assets to `dist/` and bundles the presentation separately. Vercel serves this directory alongside the functions in `api/`. Pushes to `main` deploy to production automatically, and other branches get preview deployments.
