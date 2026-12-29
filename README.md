# 學神 Hodgson

Practise two Hong Kong driving test routes in your browser. Hodgson uses **Unity Web** for the street view, mirrors and vehicle physics. Driving requires WebGL 2. Enable browser hardware acceleration for smoother driving. The interface is available in English and Traditional Chinese.

| Vehicle | Practice area | Transmission |
| --- | --- | --- |
| Class 1 · Private car | Happy Valley | Manual or automatic |
| Class 2 · Light goods vehicle | So Kon Po and Broadwood Road | Manual or automatic |

## Contributing · 參與貢獻

[Report a bug, correct a route or suggest a feature](https://github.com/iamtlcs/hk-mock-driving-test/issues/new/choose) in English or Traditional Chinese. 歡迎用繁體中文回報問題、修正路線或提出建議。

Read the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md) before opening a PR. Please [report security issues privately](SECURITY.md).

## Gameplay

[![A delivery scooter overtakes on the right, followed by a before-and-after view of Leighton Road](docs/preview/four-drives.webp)](docs/preview/four-drives.mp4?raw=true)

**[Watch the four-drive montage](docs/preview/four-drives.mp4?raw=true)** · 1:11 · 720p · MP4 · 34 MB

Compare the streets and cockpits before and after the Unity overhaul across two 1A private car drives and two 2A light goods drives. At **0:26**, watch the scooters overtake from above and from the driver’s seat.

The [driver’s seat](docs/preview/cockpit.jpg) is on the right. Press **Q** for the [left mirror](docs/preview/left-mirror.jpg), **E** for the [right mirror](docs/preview/right-mirror.jpg) or **X** for the [centre mirror](docs/preview/rear-mirror.jpg). The door mirrors stay to either side as you glance towards them. A quick glance up shows the centre mirror with the road still in view. Hold the key to keep looking.

During a [blind-spot check](docs/preview/shoulder-van.png), the camera turns independently of the dashboard. The wheel and gauge needles respond to the vehicle. Enable reduced motion on your device to disable road vibration, cornering lean and brake dive.

The [driving guide](docs/driving.md#finding-the-return-turn) explains the two return turns. Preview the [Broadwood Road junction](docs/preview/broadwood-link.jpg) and the [practice yard](docs/preview/parking.jpg). In **Route & parking → Street landmarks**, explore [Lee Gardens](docs/preview/lee-gardens.jpg) on the light-goods route or [Moulin Court](docs/preview/moulin-court.jpg) on the [private-car loop](docs/private-streets.md).

On a phone, turn to landscape. See the [automatic](docs/preview/mobile-auto.png) and [manual](docs/preview/mobile-manual.png) controls. Steer with your left thumb and slide up on the accelerator or brake with your right thumb. Tap a mirror or blind-spot button for a quick check or hold to keep looking.

### Earlier gameplay recordings

The following clips and route screenshots show the previous cockpit and streets.

[![Hodgson gameplay showing a blind-spot check, a look around the Leighton Road junction and a mirror check beside the tram tracks](docs/preview/hodgson.webp)](docs/preview/hodgson.mp4)

**[Watch the 10-second montage](docs/preview/hodgson.mp4)** · 720p · 24 fps · Silent

- [Hawthorn Road — right mirror and blind-spot check](docs/preview/happy-valley.mp4)
- [Leighton Road — looking around the Percival Street junction](docs/preview/percival.mp4)
- [Wong Nai Chung Road — left mirror check beside the tram tracks](docs/preview/wong-nai-chung.mp4)

[Stadium Path preview](docs/preview/stadium-path.mp4) · [Setup](docs/preview/setup.jpg) · [Blue Pool Road](docs/blue-pool-approach.webp) · [Wong Nai Chung Road](docs/wong-nai-chung-tramway.webp)

## Start driving

New players start in **Guided practice** with automatic transmission and low traffic. The simulator remembers your selections. Choose **Free practice** for retries or **Mock test** for a simulated assessment. Open **Route & parking** to preview the streets or practise parking and three-point turns.

Before moving off, check the right mirror with **E**, check the right blind spot with **Shift + E** and signal with **C** in any order. Let each glance finish before starting the next one. Once all three checks are complete, the guide shows how to move off. If you wait too long, it tells you which check to repeat.

Use **W / S** to accelerate or brake, **A / D** to steer and **Space** for the handbrake. Signal with **Z / C** and cancel with **V**. Drag the windscreen to look around or hold **Page Up** to see a [nearby traffic light](docs/broadwood-signal.webp).

Press **Esc** to pause or end the drive. Guest reports and replays stay in your browser. See the [driving guide](docs/driving.md) for manual gears, touch controls and gamepads.

For a short exercise, open **Route & parking → Street landmarks → Pedestrian hazard** and choose **Practise spotting pedestrians · Guided**. [See how to retry or return to your road checkpoint](docs/driving.md#practise-spotting-pedestrians).

If the graphics stop, choose **Retry** to restore the view, then **Resume drive**. You can replay the most recently loaded route offline in the same tab. Reloading the page or switching routes may require a connection.

> **For familiarisation only.** Hodgson is unofficial and cannot replace professional driving lessons. The techniques shown may differ from your instructor’s teaching, and the scoring criteria may differ from those your examiner applies. A simulated score cannot predict or guarantee a pass.
>
> The routes are reconstructions based on data and rules available on 21 December 2026. Conditions and test requirements may have changed. Follow current Transport Department guidance and your examiner’s instructions. To the extent permitted by law, we accept no responsibility for your test result or for any loss or damage caused by relying on Hodgson.

## Run locally

Use Node.js 24, npm and a WebGL 2 browser. The Unity Web player is included. You can run the simulator without installing Unity or setting up API keys.

```sh
npm ci
npm run dev
```

Open the address printed by Vite, usually [localhost:5173](http://localhost:5173). Run `npm test` for the simulation tests and `npm run build` to create the deployable `dist/` folder. See [Unity Web build and verification](unity-project/README.md) when changing the player.

The [chaos test report](docs/playtest.md) includes the traffic sweeps, browser interruptions and commands for reproducing them.

## Deployment

See the [build and deployment guide](DEPLOYMENT.md) for testing, publishing, troubleshooting and rollback.

[Hodgson on Vercel](https://hodgson-driving-test.vercel.app/) serves the Unity Web player committed in `public/unity/`. The browser renders the scene and runs the simulation.

Connect the repository with `main` as the production branch and the repository root as the project directory. [vercel.json](vercel.json) runs `npm ci` and `npm run build`, then serves `dist/`. Enable Web Analytics and Speed Insights in the Vercel dashboard.

**Changing Unity code or textures?** Close the Unity Editor and run `npm run build:unity` locally with Unity 6000.7.0f1 and Web Build Support installed. This regenerates textures, compiles and checks the player, then builds the site. Commit the updated player files with your source changes. See the [Unity build guide](unity-project/README.md) for custom editor paths and testing.

## APIs and data sources

Hodgson bundles its map data with the app. The [import scripts](scripts/) use [Hong Kong’s CSDI APIs](https://portal.csdi.gov.hk/csdi-webpage/apilist) and government datasets to build the streets. Traffic and pedestrians are simulated locally. See [checking buildings and road paint in Street View](docs/map-review.md) and [how the models are made](ARTWORK.md#driving-scene).

<details>
<summary>Route, driving and map references</summary>

| Used for | Sources |
| --- | --- |
| Practice routes | [Driving school route descriptions](https://www.driving.com.hk/exam-routes-hongkong) · [Hung Chun vehicles](https://www.hungchun.com/私家車/) · [Tak On vehicles](https://www.driving.com.hk/primary-vehicles) |
| Driving rules | [Transport Department test guide](https://www.td.gov.hk/filemanager/en/publication/guide%20to%20private%20car%20and%20light%20goods%20vehicle%20driving%20test_eng_202511.pdf) · [Road Users’ Code](https://www.td.gov.hk/en/road_safety/road_users_code/index.html) · [Box junctions](https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_5_for_all_drivers/traffic_light_junctions_/) |
| Roads and markings | [Road Network](https://data.gov.hk/en-data/dataset/hk-td-tis_15-road-network-v2) · [Traffic Aids Drawings](https://data.gov.hk/en-data/dataset/hk-td-tis_16-traffic-aids-drawings-v2) · [Road marking standards](https://www.td.gov.hk/filemanager/en/content_5055/V3_08_2026.pdf#page=528) · [Give Way sign](https://www.td.gov.hk/filemanager/en/content_5055/V3_08_2026.pdf#page=23) |
| Kerbs and crossings | [iB1000 topographic map](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-development-hkms-digital-b1k) · [3D Pedestrian Network](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-pedestrian-network) |
| Traffic levels | [Transport Department traffic census](https://atc.td.gov.hk/pdf/2025/ATC2025-AppendixC.pdf) · [Sing Woo Road counts](https://atc.td.gov.hk/pdf/2025/S1016.pdf) · [How traffic is modelled](docs/reference.md#junctions-and-traffic) |
| Buses and parking | [Bus routes](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson/resource/e9900c0d-bfb3-4a33-a2c7-8e3fdf301798) · [Bus stops](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson/resource/4f569479-8712-4bfb-a812-e4a0f7102542) · [Metered spaces](https://data.gov.hk/en-data/dataset/hk-td-msd_1-metered-parking-spaces-data/resource/7cd4bab6-45f7-4963-a61d-a51894238840) |
| Street details | [Street name plates](https://data.gov.hk/en-data/dataset/hk-hyd-csdi-street-name-plate/resource/c996fcb4-29d7-4a86-97f3-3d4f24125ba1) · [Lamp posts](https://data.gov.hk/en-data/dataset/hk-hyd-plis-lamppostdata) · [Trees](https://data.gov.hk/en-data/dataset/hk-hyd-csdi-tree-hyd) |
| Buildings | [Lands Department footprints](https://portal.csdi.gov.hk/geoportal/?datasetId=landsd_rcd_1637211194312_35158&lang=en) · [Open3Dhk models](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-visualisation-map-individualised-models) |
| Elevation and scenery | [2020 LiDAR](https://data.gov.hk/en-data/dataset/hk-cedd-csu-lidar) · [5 m terrain model](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm) · [Registered slopes](https://data.gov.hk/en-data/dataset/hk-cedd-csu-cedd-man-made-slopes) · [Habitat map](https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-habitatmap) |

Government data © Government of the Hong Kong Special Administrative Region. See the [building credits](public/landmarks/NOTICE.txt) and [terrain and texture credits](public/scene/NOTICE.txt).

</details>

**Optional Street View** opens via [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started#street-view-action) without a key. The [Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) uses the optional `VITE_GOOGLE_MAPS_EMBED_KEY` for inline previews. Opening either view sends the simulated location and heading to Google.

[Driving guide and full controls](docs/driving.md) · [Technical reference](docs/reference.md) · [Artwork credits](ARTWORK.md)

### Happy Valley tramway

Trams follow the clockwise Happy Valley branch on the [Hong Kong Tramways route map](https://hktramways.com/images/googleMap/HK-tram-route-map-EB.pdf). The track geometry comes from the Lands Department’s iB1000 rail lines, and the stop locations come from the [Transport Department’s tram dataset](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson/resource/946ffaea-e294-49b9-9ca9-60422747923b). Speeds and waiting times are simulated. See [how the track is generated](docs/reference.md#happy-valley-tramway).

## Drive history and video clips

Guests keep 10 reports with full replays on this device until replaced or site data is cleared. Signing in leaves guest drives on the device. Sign out to see them again.

With [Google sign-in configured](DEPLOYMENT.md#optional-google-login-and-cloud-history), cloud history retains the latest 10 reports for up to 15 days and the latest 3 replays for up to 7 days. Each limit applies across both routes. Save a video before the replay expires or a new drive replaces it.

Open a report, select **Replay**, move to the desired start time and choose **Record clip**. Keep the tab visible and choose **Stop & save** or let the replay finish. Supported browsers download a silent WebM or MP4 of the main camera in real time. Cockpit recordings include the dashboard and mounted mirrors. The on-screen controls and separate parking camera are excluded.

## License

The [MIT License](LICENSE) covers Hodgson’s original source code, including the web app, Unity scripts and shaders, database migrations, tests and build tools. Keep the copyright and license notice with copies or substantial portions of that code.

The code license excludes artwork, models, textures, recordings, survey data and generated maps. See the [artwork credits](ARTWORK.md), [building notice](public/landmarks/NOTICE.txt) and [terrain notice](public/scene/NOTICE.txt). Check the applicable permissions before reusing these materials.

The compiled player in `public/unity/` includes the Unity runtime and bundled assets. Unity, third-party packages, fonts and brand marks retain their own terms.

### Vercel and Supabase

| Package | Use in Hodgson | Package license |
| --- | --- | --- |
| `@vercel/analytics` | Web Analytics | MIT |
| `@vercel/speed-insights` | Browser performance metrics | Apache-2.0 |
| `@supabase/supabase-js` | Authentication, drive history and replay storage | MIT |
| `botid` | Installed but unused by the static app | [Vercel BotID terms](https://www.npmjs.com/package/botid?activeTab=code) in the package’s `LICENSE.md`. No standalone redistribution. |

The MIT license covers Hodgson’s own integration code, SQL migrations and replay function. Keep the applicable third-party notices when distributing builds. Hosting and cloud features are governed separately by the [Vercel terms](https://vercel.com/legal/terms) and [Supabase terms](https://supabase.com/terms). Use your own projects and credentials when [deploying a fork](DEPLOYMENT.md).
