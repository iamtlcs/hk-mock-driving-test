# Reviewing buildings and road markings

Use **Route & parking** to locate a reported issue. Record the vehicle class, distance from the start, direction of travel and which side of the road is affected. In the repo root, run either command with the distance in metres.

```sh
npx tsx scripts/map-review.ts van 940
npx tsx scripts/map-review.ts car 370
```

The command generates four [Google Maps Street View links](https://developers.google.com/maps/documentation/urls/get-started) using the same local grid conversion as the in-app preview. They open the road ahead, the right side, behind and the left side. Check the camera location after Maps selects a nearby panorama. In Street View, note the capture month and year, check any newer imagery, and move to the next panorama for a second angle. Check building entrances, the number of storeys, kerbs, line patterns and whether temporary roadworks explain the difference.

## Current checks

In December 2026 we checked these points in Google Street View. Maps initially showed January 2024 at all four. Open **See more dates** to check for newer views. The links may snap to a different panorama as coverage changes. Each date below describes the image reviewed at that location. Conditions today can differ.

| Location | Capture | Features visible |
| --- | --- | --- |
| [Caroline Hill Road fork](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=22.2769598%2C114.1852077&heading=329&pitch=0&fov=90) | January 2026 | Signalised crossing, yellow stripes, pedestrian rails and a dark glazed corner building. The [December 2025 view further south](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=22.2768359%2C114.1852876&heading=350&pitch=0&fov=90) is inside a temporary covered footway. |
| [42 Leighton Road](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=22.2776249%2C114.1842080&heading=298&pitch=0&fov=90) | January 2024 | Shop arcade, railings, double yellow kerb lines, transverse stop line and yellow pedestrian crossing. |
| [188 Wong Nai Chung Road](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=22.2761631%2C114.1825738&heading=67&pitch=0&fov=90) | January 2026 | Green property shop, recessed passage and raised planter. The January 2024 view also shows the bus stop lettering more clearly. |
| [131 Wong Nai Chung Road](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=22.2750470%2C114.1831023&heading=66&pitch=0&fov=90) | January 2024 | The Leighton Hill motor court has a curved podium, gold crest, double yellow lines and white keep-clear markings beside the tram track. |

We used the views for visual checks. The survey data supplies the building footprints and road alignment. The two Wong Nai Chung Road stencils are approximate and affect only the rendered scene. The review covers these locations, with no route-wide guarantee of current building or shop details.

## Rebuilding the survey supplements

Use the [government survey imports](reference.md#updating-content) for geometry. Once the streetscape import finishes, reuse its cache and Traffic Aids Drawings geodatabase.

```sh
python scripts/street-infill.py .cache/streets /path/to/dTAD_IRNP.gdb
npx tsx --test tests/neighbourhood.test.ts
```

The script writes display geometry to `src/streetInfill.json`. It recovers small Lands Department footprints excluded by area and simplified envelopes, and TD lines more than eight metres from the route on mapped approach roads. It excludes existing walls, paved footways, crossings, yellow boxes, parking bays and the Caroline Hill reconstruction as appropriate. The two routes currently gain 39 building footprints and 52 marking polylines in total. A polyline may contain several dashes. Changes to assessed lanes need a separate review of the route and scoring data.
