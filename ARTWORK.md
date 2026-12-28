# Setup screen artwork

The vehicle illustrations were generated with the built-in image generation tool. The setup screen draws the selected route from the simulator’s map data.

## public/prius.webp, public/hiace.webp and public/echo.webp

A game asset sheet with transparent background, 3 equally spaced horizontal rows, each containing one photorealistic pristine vehicle viewed from its front three-quarter angle. Cars facing left, front bumper on left and more of the side visible on right. All vehicles centered, full length, all wheels visible. No cropping, no overlap. Clear transparent space between rows. Consistent soft natural studio lighting, white glossy paint, black windows, black tires, silver wheels, small clean white number plates, realistic fine detailing, very subtle contact shadows. No typography, no headings or text or people. TOP ROW: a 2014 Toyota Prius C small 5-door hatchback, white. MIDDLE ROW: a white 2019 Toyota Hiace standard roof panel van, cargo side paneled with white sheet metal and front row windows tinted. BOTTOM ROW: a white 2003 Toyota Echo compact sedan. Three rows of equal height, wheels at the bottom of their own row, portrait layout.

The transparent sheet was sliced into three WebP assets. Vehicle selection displays the associated row.

# Driving scene

Use simple silhouettes, chamfered edges and solid colours. The cabin and vehicles share charcoal trim, blue-grey glass and pale instrument markings. Reserve strong saturated colours for lamps, signs, paint and transport liveries. The windows and entrances of nearby buildings have depth. More distant blocks use procedural bays. Trees have tapered branches, uneven crowns and small openings between sprays of leaves. The bilingual atlas supplies lettering and traffic symbols.

## Roadside trees

[Planting.cs](unity-project/Assets/Planting.cs) builds the trees inside each Unity street mesh. Each tree’s location determines its shape, lean and colour so it stays the same when the cell reloads. Roadside trees have secondary forks and small outer clusters. Distant woodland uses fewer branches. The [street shader](unity-project/Assets/Shaders/Resources/Street.shader) applies a repeating [leaf mask](scripts/foliage.mjs) to the crown and its shadow. Running `npm run build:unity` regenerates the mask and builds the player.

The street compiler reserves half the width of each planting envelope for the crown when checking signal visibility. It [samples the finished terrain](src/hills.ts) around each trunk to bury the base on slopes.

| Route and preview distance | Previous trees | Updated trees |
| --- | --- | --- |
| Private car · Blue Pool Road at 903 m | [Before](docs/preview/trees-car-before.jpg) | [After](docs/preview/trees-car.jpg) |
| Light goods · Wong Nai Chung Road at 1,100 m | [Before](docs/preview/trees-van-before.jpg) | [After](docs/preview/trees-van.jpg) |

## Blender cabin

From the repository root, regenerate the cabin with Blender 4.5 and then rebuild Unity.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/cabin.py
npm run build:unity
```

The script writes vertex colours, normals and indexed triangles into [Cabin/Resources](unity-project/Assets/Cabin/Resources). Dimensions are metres relative to the driver's eye. Keep the wheel and instrument needle pivots aligned with [DriverRig](unity-project/Assets/Cabin/DriverRig.cs). The car and van use the same interior design with different driver heights, seat offsets and cabin proportions.

## Blender landmarks

Open [Hodgson-landmarks.blend](survey/Hodgson-landmarks.blend) in Blender 4.5. Select a building in the `car` or `van` collection and use **Frame Selected** to jump to it. The scene starts at St Margaret’s Church. Objects record their source footprint IDs and, where available, survey sheets and parts.

[The generator](scripts/landmark_models.py) pairs the UV triangles in `survey/landmarks` with 50 archived Lands Department WebP sheets. It samples colours on the corresponding faces, groups similar tones and adds site-specific geometry for the entrances, windows, roofs and other details. Coordinates are metres east and north of HK1980 (837000, 814000), with heights in HKPD. Keep the [source and rights notice](public/landmarks/NOTICE.txt) with copies.

The generator loads [Blue Pool and Holly Road](scripts/landmark_bluepool.py), [Sing Woo Road](scripts/landmark_singwoo.py), [Leighton Road](scripts/landmark_leighton.py), [Lee Gardens](scripts/landmark_gardens.py) and [Wong Nai Chung Road and So Kon Po](scripts/landmark_valley.py) into one scene. Each replacement owns its survey footprint IDs. Five Lee Gardens sites lie outside the archived WebP coverage. Their catalog entries have a null `page` and an explicit local origin. The generator uses mapped CSDI outlines and roof levels for these buildings. The exporter checks pairs of separate models on each route for triangle intersections after rounding positions to centimetres. Set the podium roof and tower base together when fitting stacked buildings. The [footway compiler](scripts/neighbourhood.py) clips entrance paving against the existing roads and paths.

To change a model in the game, edit its function in the generator or district script. The Blender file is an editable snapshot. Regeneration overwrites it, so save any manual edits separately. Run these commands from a checkout with Git commit `9726dc8` available. Set `LANDMARK_GIT` to the Git executable if Blender cannot find it on PATH.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/landmark_models.py -- survey/Hodgson-landmarks.blend
npm run build
```

Omit `-- survey/Hodgson-landmarks.blend` to regenerate just the geometry and catalog in [survey/architecture](survey/architecture). Regular builds use those checked-in files. The [street compiler](src/landmarkModels.ts) replaces the corresponding footprint IDs and packs the geometry into the existing Unity cells. The browser needs neither Blender nor the source WebPs. Run `npm test` to check placement, road clearance and signal sightlines.

## Street materials

[CityBlock](unity-project/Assets/CityBlock.cs) builds walls, roofs and window bays. The offline wall survey and historical screenshots use adapted Lands Department data © Government of the Hong Kong Special Administrative Region, DATA.GOV.HK. See the [source and rights notice](public/landmarks/NOTICE.txt). The scene uses repeating ground materials. The asphalt was generated with the built-in image tool and converted to WebP using Sharp.

### unity-project/Textures/asphalt.webp

> A seamless repeating square texture for a realistic driving simulator. Straight down orthographic full frame photograph of a 4 meter square of dry, worn, medium charcoal gray urban road asphalt. Fine aggregate grains with tiny glints and subtly patchy diffuse tone variation from natural traffic wear, very fine subtle faint short cracks in a few spots. Uniform grey color, lightly worn, no dramatic marks, no lines, no markings, no objects, no edges. Flat overcast diffuse illumination across the entire frame, no vignetting, true neutral color, perfectly tileable PBR albedo texture.

## Hillside materials

[Leafy Grass](https://polyhaven.com/a/leafy_grass) by Charlotte Baglioni, [Mossy Rock](https://polyhaven.com/a/mossy_rock) by Rob Tuytel and [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006) by Charlotte Baglioni and Dario Barresi are [CC0 assets from Poly Haven](https://polyhaven.com/license). The simulator projects them in metres. The Unity street shader blends grass and rock based on the surface angle and uses concrete on walls. See [the terrain source notice](public/scene/NOTICE.txt) for data credits.

## Happy Valley traffic

Unity builds original low-poly street models in `unity-project/Assets/StreetActors.cs`. Each vehicle uses a continuous shell with shaped glazing, separate lamps, trim, mirrors and wheel geometry. Warm neutrals, blue-grey glass and saturated transport liveries distinguish vehicle classes. Route lettering and taxi signs use the bilingual sign atlas. The bus and taxi operators are fictional.

Both delivery scooters have teal bodywork. The Keeta rider uses yellow and green, and the foodpanda rider wears pink. Each insulated box has a reflective stripe and plain text on its back and sides. The lettering comes from two strips in cell zero of the shared sign atlas. Plain street faces use solid material 65. Both rider designs share the same simulated driving behaviour.

Pedestrians share a library of 24 clothing and body variations. Their 20-pose gait uses planted feet, bent knees and opposing arm swings. Unity caches one mesh per requested style and pose for reuse across the street and mirrors.

References for proportions, paint and lettering include [school private light buses](https://www.flickr.com/photos/legoblock/albums/72157675182797514/), [public light buses](https://en.wikipedia.org/wiki/Public_light_bus) and [a Hong Kong coach fleet](https://www.psg.com.hk/fleet). The green minibus displays the Causeway Bay (Lan Fong Road) destination of [route 30](https://h2-app-rr.hkemobility.gov.hk/ris_page/get_gmb_detail.php?lang=EN&route_id=2003472). It follows the Sing Woo Road section and turns into Village Road. Arrival times are simulated.
