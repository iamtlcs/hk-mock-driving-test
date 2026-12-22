# DriveHK for Unity Web

## Live route comparison

With the Unity Web build present, start Vite with `npm run dev` from the repository root and open [the comparison](http://localhost:5173/compare/). Use `?renderer=unity`, `?renderer=babylon` or `?renderer=both` on the main app. The normal entry stays on Babylon.js.

The live mode shares DriveHK’s JavaScript session, physics, assessment, traffic, scene graph and cockpit. Unity draws the road, moving actors, signals, landmarks and mirror views. The bridge sends visible mesh data on demand and updates poses and cameras each frame. Both use the same assets in this mode. Split view shares GPU time and each side can present a frame at a slightly different time.

The separate frame test plays the same 15-second sequence in each renderer after a three-second warm-up. It counts completed canvas copies. The 1% low uses the slowest 1% of frame intervals and is omitted below 100 intervals. First frame includes loading and is sensitive to caching. These results describe this implementation on this device.

For a fresh checkout, follow steps 1, 2 and 5 below. To package both modes run `npm run build:unity`, then `npm run preview -- --outDir dist-unity --port 5174` and visit [the packaged comparison](http://localhost:5174/compare/). The normal production build excludes Unity’s player files.

With the packaged preview running, `node tests/unity.mjs` checks all eight split-view canvases and the four Unity-only views, acceleration, braking, reverse and session exit. On Windows set `EDGE=1` to test with Edge. The default Chromium test uses software rendering.

## Original junction study

[Open the comparison](../docs/unity/index.html) directly in your browser or visit [the local preview](http://localhost:5173/docs/unity/) with Vite running. Drag the divider to compare the current Babylon.js scene with the Unity Editor at 1280 × 720.

## Standalone junction demo

After building the Web target, run this from the repository root and open [the Unity player](http://localhost:5174/).

```sh
python3 -m http.server 5174 --bind 127.0.0.1 --directory unity-demo/Build/Web
```

Press **B** or use the asset toggle to compare the original vehicles and foliage with the new models from the same viewpoint. This standalone page runs the original drill without the shared route simulation. Stop the packaged preview first if using the same port.

The Windows player is generated locally at `Build/Windows/DriveHK.exe`. Keep the files next to the executable. Press **1** for Leighton Road or **2** for Link Road. Use **W/S** to move up to 12 metres, **A/D** to turn, **R** to reset and **Esc** to exit.

## Queue stopping drill

Press **T** or select **Practise stopping**. Hold **W** to accelerate and **S** to brake. Steer with **A/D**. Follow the white car as it slows for the red light. Stop with a 1–4 metre bumper gap for 1.5 seconds. **R** retries the drill. Select either road to resume free view.

The drill uses a simplified bicycle steering model and a scripted lead car on the straight approach to stop line 980354. Only the lead car moves. Contact and lane departures use approximate distances. The thresholds are practice targets, not official test criteria. There are no working mirrors, full traffic simulation or general collision detection. In free view all traffic remains stationary.

## What the comparison measures

The exporter takes two separate snapshots from the app’s van preview cameras at stations 488 and 1567. It fixes the capture resolution, exports transformed mesh buffers and converts the loaded texture pages to PNG. Unity reads the buffers in metres, with the same camera position, rotation and vertical field of view. The binary data and local builds are ignored by Git.

Unity uses the built-in rendering pipeline, a custom surface shader, directional shadows and fog. The materials, shadowing and sky differ between engines. This comparison cannot isolate engine performance. The Unity version still shows some shadow edges under painted markings. The enhanced scene adds procedural saloons, taxis, wheels, tree branches and leaf clusters. Paint, chrome and glass use a physically based shader with simulated reflections. Building textures still come from the original snapshots. Compare the two Unity asset sets before attributing visual differences to the engine.

## Reproduce

1. From the repository root, install dependencies with `npm ci` and Chromium with `npx playwright install chromium`. Run `node scripts/unity-demo.mjs` to generate the local Resources folder and Babylon.js captures.
2. Open this folder in Unity 6000.7.0f1. Open `Assets/Demo.unity` and press Play. The camera creates the street at runtime.
3. Choose **DriveHK → Capture comparison** in the editor, then run `node scripts/unity-demo.mjs --publish` from the repository root. This writes the Unity WebP files locally.
4. Choose **DriveHK → Build Windows** to rebuild the local player. Run `Build\Windows\DriveHK.exe -batchmode -nographics -testJunctions -logFile smoke.log` from this directory to verify scene loading.
5. The experimental **DriveHK → Build Web** command requires Web Build Support for the matching editor. Switch the active platform to Web first. The build copies Browser/index.html into Build/Web and emits uncompressed files. Serve them with the command above.

The prototype uses the same [government buildings](../public/landmarks/NOTICE.txt) and [scene assets](../public/scene/NOTICE.txt) as DriveHK. See [data sources](../README.md#apis-and-data-sources).
