# DriveHK Unity Web

Run `npm ci` and `npm run dev` from the repository root. The normal drive, previews and replays all use the Web player in `public/unity`. Keep its four files together. No Unity installation is needed to drive or to run `npm run build`.

Unity owns rendering, lights, shadows, four camera frusta, the 120 Hz vehicle integrator, powertrain and nearby vehicle clearance queries. The web client compiles the route survey into vertex buffers. It streams these into Unity as the driver moves. React handles input, instruments, reports and storage. TypeScript coordinates traffic routes, pedestrian timing and assessment and keeps a reference model for offline tests. A single Unity instance services each active view.

## Rebuild the player

1. Install Unity 6000.7.0f1 with Web Build Support.
2. From the repository root, run `node scripts/unity-textures.mjs` to generate the ignored source textures. Old comparison snapshots (`view*.bytes`, `street*.png`) are unnecessary and should be kept outside Assets.
3. Open `unity-demo` in Unity, select Web as the active target and choose **DriveHK → Build Web**. The batch equivalent uses `-batchmode -quit -projectPath /absolute/path/to/unity-demo -buildTarget WebGL -executeMethod Demo.Web`.
4. Run `npm run build:unity` to stage the player and build the web application. Commit the four files in `public/unity` together when the player changes.
5. Run `npm run preview -- --port 5173` and `node tests/unity.mjs`. Set `EDGE=1` for an installed Windows Edge or install Playwright Chromium. Use `BASE_URL` to test another port.

The player expects the DriveHK page to supply data through the WebGL plugin. Use the app URL to play. The previous two-engine comparison is preserved in commit 3977262. See [data sources](../README.md#apis-and-data-sources) and [asset credits](../public/scene/NOTICE.txt).
