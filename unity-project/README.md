# Hodgson Unity Web

Run `npm ci` and `npm run dev` from the repository root. The normal drive, previews and replays all use the Web player in `public/unity`. Keep its four files together. No Unity installation is needed to drive or to run `npm run build`.

Unity renders the main view, three mounted mirrors and an optional reversing camera, animates the cabin and people, builds the street models and markings, and runs vehicle physics at 120 Hz. React handles the menus, input, HUD, reports and storage. TypeScript still coordinates traffic routes, pedestrian timing, assessment and replays. Only the offline tests use the [reference powertrain](../tests/referencePhysics.ts). A live drive requires the Unity physics bridge.

## Runtime data

- `npm run dev` and `npm run build` run `npm run bake` first. The offline [survey compiler](../src/surveyBake.ts) samples elevations and pavement edges and groups the streets into cells. Re-run the bake after editing survey inputs while Vite is running.
- [bake-streets.ts](../scripts/bake-streets.ts) writes one file per vehicle class in the ignored `src/generated/` directory. Vite gives these files content hashes. A drive fetches the selected route only. The host reads the street names for bilingual signs and transfers the compressed survey to [RouteSurvey](Assets/RouteSurvey.cs) once. Unity unpacks nearby cells, changes signal lamps and releases distant meshes.
- [scene.ts](../src/scene.ts) sends a view count, 22 driver values including mirror zoom, the yard flag, the drawing distance and nine values per actor. Keep this layout in sync with [DriverRig](Assets/Cabin/DriverRig.cs), [LiveRoute](Assets/LiveRoute.cs) and [Ready.jslib](Assets/Ready.jslib). Changing this interface requires a player rebuild.
- See [Blender cabin](../ARTWORK.md#blender-cabin) to regenerate the original cabin meshes.

## Rebuild the player

1. Install Unity 6000.7.0f1 with Web Build Support and activate the editor. Close the project before running the batch build.
2. Run `npm ci` in the repository root. The build script looks for the Windows Unity Hub installation from Windows or WSL. For another installation, set `UNITY_EDITOR` to the full path of the Unity executable.
3. Run `npm run build:unity`. It converts [source textures](Textures/) into PNGs in `Assets/Resources`, runs `Demo.Web`, checks the success marker in `UnityWebBuild.log`, validates the player and stages its four files in `public/unity`. Vite then builds `dist/`.
4. If you already built with **Hodgson → Build Web** in the editor, run `node scripts/build-unity.mjs --stage-only` followed by `npm run build`. Regenerate changed textures with `node scripts/unity-textures.mjs` before an editor build.
5. Commit changes to the four player files alongside the Unity source. Follow the [deployment instructions](../README.md#deployment) for Vercel.

The player expects the Hodgson page to supply data through the WebGL plugin. Use the app URL to play. See [data sources](../README.md#apis-and-data-sources) and [asset credits](../public/scene/NOTICE.txt).

## Verify the player

Run `npm run preview -- --port 5173` after a production build and `node tests/unity.mjs` in a second terminal. Use `EDGE=1` for Windows Edge or install Playwright Chromium. Stop the preview before starting the development server on that port.

With the development server running on port 5173, use `npm run test:unity-routes` to drive both routes against the compiled Unity physics. It runs the same automatic steering and pedal inputs as `npm run test:routes` and checks route completion, kerb contact and actor overlap. This test skips rendering to run faster.

Use `npm run test:browser` against the production preview on port 4173 to check the cameras, both gearboxes, report history, replay and yard exercises. The browser tests support `EDGE=1` and `BASE_URL`.
