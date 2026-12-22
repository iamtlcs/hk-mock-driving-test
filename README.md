# DriveHK

DriveHK is a desktop browser simulator for practising Hong Kong driving tests. Drive a **Class 1 private car** in Happy Valley or a **Class 2 light goods vehicle** in So Kon Po. Both offer manual and automatic transmission.

Choose **Guided practice** for prompts, **Free practice** for retries, or **Mock test** for a simulated assessment.

> **For familiarisation only.** DriveHK is unofficial and cannot replace professional driving lessons. The techniques shown may differ from your instructor’s teaching, and the scoring criteria may differ from those your examiner applies. A simulated score cannot predict or guarantee a pass.
>
> The routes are reconstructions based on data and rules available on 21 December 2026. Conditions and test requirements may have changed. Follow current Transport Department guidance and your examiner’s instructions. To the extent permitted by law, we accept no responsibility for your test result or for any loss or damage caused by relying on DriveHK.

## Preview

[![Guided practice on Caroline Hill Road with live mirrors and observation prompts](docs/preview/drivehk.webp)](https://github.com/iamtlcs/hk-mock-driving-test/raw/refs/heads/main/docs/preview/drivehk.mp4)

[Watch the full preview (MP4)](https://github.com/iamtlcs/hk-mock-driving-test/raw/refs/heads/main/docs/preview/drivehk.mp4) · [Video file](docs/preview/drivehk.mp4)

<details>
<summary>View screenshots</summary>

| Vehicle and mode selection | Guided drive on Caroline Hill Road |
| --- | --- |
| ![Setup screen with the So Kon Po route](docs/preview/setup.jpg) | ![Hiace cockpit with three mirrors and route guidance](docs/preview/cockpit.jpg) |
| **Leighton Road signal fork** | **Hawthorn Road test centre** |
| ![Street preview at the Leighton Road junction](docs/preview/leighton.jpg) | ![Uphill approach to the test centre in Happy Valley](docs/preview/hawthorn.jpg) |

</details>

## Run locally

You'll need Node.js 24, npm and a desktop browser with WebGL 2. No account or API key is required.

```sh
npm ci
npm run dev
```

Open the URL shown in the terminal, usually [localhost:5173](http://localhost:5173). Choose your vehicle, transmission and mode, then select **Start driving**.

For the optional Unity Web version and side-by-side frame test, see the [renderer comparison setup](unity-demo/README.md).

## Basic controls

- **W / S** to accelerate or brake, **A / D** to steer.
- **Space** to apply or release the handbrake.
- **Z / C** to signal left or right, **V** to cancel.
- **Esc** to pause or choose **End drive & view report**.

## APIs and data sources

DriveHK bundles its map data with the app. The [import scripts](scripts/) use [Hong Kong’s CSDI APIs](https://portal.csdi.gov.hk/csdi-webpage/apilist) and government datasets to build the streets. Traffic and pedestrians are simulated locally.

<details>
<summary>Route, driving and map references</summary>

| Used for | Sources |
| --- | --- |
| Practice routes | [Driving school route descriptions](https://www.driving.com.hk/exam-routes-hongkong) · [Hung Chun vehicles](https://www.hungchun.com/私家車/) · [Tak On vehicles](https://www.driving.com.hk/primary-vehicles) |
| Driving rules | [Transport Department test guide](https://www.td.gov.hk/filemanager/en/publication/guide%20to%20private%20car%20and%20light%20goods%20vehicle%20driving%20test_eng_202511.pdf) · [Road Users’ Code](https://www.td.gov.hk/en/road_safety/road_users_code/index.html) · [Box junctions](https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_5_for_all_drivers/traffic_light_junctions_/) |
| Roads and markings | [Road Network](https://data.gov.hk/en-data/dataset/hk-td-tis_15-road-network-v2) · [Traffic Aids Drawings](https://data.gov.hk/en-data/dataset/hk-td-tis_16-traffic-aids-drawings-v2) · [Road marking standards](https://www.td.gov.hk/filemanager/en/content_5055/V3_08_2026.pdf#page=528) · [Give Way sign](https://www.td.gov.hk/filemanager/en/content_5055/V3_08_2026.pdf#page=23) |
| Kerbs and crossings | [iB1000 topographic map](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-development-hkms-digital-b1k) · [3D Pedestrian Network](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-pedestrian-network) |
| Buses and parking | [Bus routes](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson/resource/e9900c0d-bfb3-4a33-a2c7-8e3fdf301798) · [Bus stops](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson/resource/4f569479-8712-4bfb-a812-e4a0f7102542) · [Metered spaces](https://data.gov.hk/en-data/dataset/hk-td-msd_1-metered-parking-spaces-data/resource/7cd4bab6-45f7-4963-a61d-a51894238840) |
| Street details | [Street name plates](https://data.gov.hk/en-data/dataset/hk-hyd-csdi-street-name-plate/resource/c996fcb4-29d7-4a86-97f3-3d4f24125ba1) · [Lamp posts](https://data.gov.hk/en-data/dataset/hk-hyd-plis-lamppostdata) · [Trees](https://data.gov.hk/en-data/dataset/hk-hyd-csdi-tree-hyd) |
| Buildings | [Lands Department footprints](https://portal.csdi.gov.hk/geoportal/?datasetId=landsd_rcd_1637211194312_35158&lang=en) · [Open3Dhk models](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-visualisation-map-individualised-models) |
| Elevation and scenery | [2020 LiDAR](https://data.gov.hk/en-data/dataset/hk-cedd-csu-lidar) · [5 m terrain model](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm) · [Registered slopes](https://data.gov.hk/en-data/dataset/hk-cedd-csu-cedd-man-made-slopes) · [Habitat map](https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-habitatmap) |

Government data © Government of the Hong Kong Special Administrative Region. See the [building credits](public/landmarks/NOTICE.txt) and [terrain and texture credits](public/scene/NOTICE.txt).

</details>

**Optional Street View** opens via [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started#street-view-action) without a key. The [Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) requires a key for inline previews. Opening either view sends the simulated location and heading to Google.

[Driving guide and full controls](docs/driving.md) · [Technical reference](docs/reference.md) · [Artwork credits](ARTWORK.md)
