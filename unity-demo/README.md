# DriveHK Unity Web

Run `npm ci` and `npm run dev` from the repository root. The normal drive, previews and replays all use the Web player in `public/unity`. Keep its four files together. No Unity installation is needed to drive or to run `npm run build`.

Unity owns rendering, lights, shadows, four camera frusta, the 120 Hz vehicle integrator, powertrain and nearby vehicle clearance queries. The web client compiles the route survey into vertex buffers. It streams these into Unity as the driver moves. React handles input, instruments, reports and storage. TypeScript coordinates traffic routes, pedestrian timing and assessment and keeps a reference model for offline tests. A single Unity instance services each active view.

## Rebuild the player

1. Install Unity 6000.7.0f1 with Web Build Support and activate the editor. Close the project before running the batch build.
2. Run `npm ci` in the repository root. The build script looks for the Windows Unity Hub installation from Windows or WSL. For another installation, set `UNITY_EDITOR` to the full path of the Unity executable.
3. Run `npm run build:unity`. It converts [source textures](Textures/) into PNGs in `Assets/Resources`, runs `Demo.Web`, checks the success marker in `UnityWebBuild.log`, validates the player and stages its four files in `public/unity`. Vite then builds `dist/`.
4. If you already built with **DriveHK → Build Web** in the editor, run `node scripts/build-unity.mjs --stage-only` followed by `npm run build`. Regenerate changed textures with `node scripts/unity-textures.mjs` before an editor build.
5. Commit changes to the four player files alongside the Unity source. Follow the [deployment instructions](../README.md#deployment) for either host.

The player expects the DriveHK page to supply data through the WebGL plugin. Use the app URL to play. See [data sources](../README.md#apis-and-data-sources) and [asset credits](../public/scene/NOTICE.txt).

## Verify the player

Run `npm run preview -- --port 5173` after a production build and `node tests/unity.mjs` in a second terminal. Use `EDGE=1` for Windows Edge or install Playwright Chromium. Stop the preview before starting the development server on that port.

With the development server running on port 5173, use `npm run test:unity-routes` to drive both routes against the compiled Unity physics. It runs the same automatic steering and pedal inputs as `npm run test:routes` and checks route completion, kerb contact and actor overlap. This test skips rendering to run faster.

Use `npm run test:browser` against the production preview on port 4173 to check the cameras, both gearboxes, report history, replay and yard exercises. The browser tests support `EDGE=1` and `BASE_URL`.
