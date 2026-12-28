# Driving guide

[Back to Hodgson](../README.md)

## Vehicles and modes

- In **Controls** or the pause menu, set **Rendering distance** for detailed buildings and **Resolution cap** for the maximum rendered width in pixels. Each defaults to **Auto** and adapts independently to frame rate. Changes apply on resume and are saved in this browser.
- Choose the vehicle class, transmission and mode. **Route & parking** opens the local map and switches the practice yard on or off. Mock test starts with the yard by default. **Esc** opens the pause menu, including checkpoint recovery and **End drive & view report**.
- Class 2 manual and automatic use Hiace reference dimensions at So Kon Po. Class 1 uses an Echo manual or a Prius C automatic in Happy Valley. The model names describe reference vehicles, with approximate physics and illustrations. See the course listings from [Hung Chun](https://www.hungchun.com/私家車/) and [Tak On](https://www.driving.com.hk/primary-vehicles).
- Guided mode gives situational prompts. Free practice allows retries and omits coaching prompts. Mock test hides coaching, keeps the overhead camera for replay, and stores the assessment at the end. Navigation speech uses installed browser voices, preferring Cantonese. Text remains available without voice support.
- Guests keep the latest 10 reports and replays locally with no time limit. IndexedDB holds sampled replays. Clearing site data removes these records. Replays use the current map geometry.
- Google sign-in shares your email and basic profile with Supabase Auth. Hodgson uses your account ID to sync drives and displays your email. No Gmail, contacts or Google Drive access is requested.
- After driving, wait for **Saved on this device** or **Saved to cloud**. A number beside History counts pending uploads. Open History to view a pending report, retry, or discard it. Discarding removes the pending copy and cannot undo a save the server already received.
- When **Drive backed up on this device** appears, you can leave and return with the same account, device and browser before the displayed deadline. **Sync later** pauses automatic retries in this tab until you choose **Resume sync** or reopen the app. The browser may warn before closing, but do not rely on this on mobile. If **Drive not saved** appears, keep this tab open and avoid refreshing. **Retry save** tries to create the local backup again and upload the drive. Clearing site data removes local copies. If storage is full, free space elsewhere and retry.
- Cloud history keeps up to 10 reports for 15 days and 3 replays for 7 days from saving. A new drive can replace a replay before its expiry date. To keep a video, open **Replay**, choose **Record clip**, then **Stop & save**. Reports remain readable after their replays expire.
- Desktop is the primary input target. Touch controls are experimental. For a wheel, use **Controls → Controller** to map axes exposed by the browser. Hardware compatibility and force feedback are not guaranteed.

## Finding the return turn

The small map rotates with the vehicle. Follow the yellow arrows. Grey roads include streets you have already driven. Near the end, look for the green finish flag.

- **Light goods** — go straight through the box at Broadwood Road onto Link Road. Downhill on Link Road, take the lane marked with a [right arrow](preview/link-arrow.jpg). Turn right **before the pedestrian island**, across the narrow part of the yellow box, onto Caroline Hill Road towards the stadium. The straight lane leads back towards Leighton Road.
- **Private car** — take the sharp left onto Blue Pool Road on the first visit. On the return along Sing Woo Road [turn right onto Holly Road](preview/holly-return.jpg) and then left onto Hawthorn Road.

To rehearse either approach, open **Route & parking → Street landmarks** and select **Link Road → Caroline Hill Road** or **Return right · Holly Road**. Choose **Practise this turn · Guided**.

If you miss a turn, the orange marker shows where you left the route. Progress pauses until you rejoin the required section. You can pause and choose **Retry checkpoint · assisted** or **Retry this turn** when practising a specific turn. A mapped detour that rejoins the same leg before the next turn can also count as assisted.

## Practise spotting pedestrians

Open **Route & parking → Street landmarks**. Select **Pedestrian hazard** on Blue Pool Road for the private car or Caroline Hill Road for light goods. Choose **Practise spotting pedestrians · Guided**. Release the handbrake and watch both pavements. You start 47 m before the crossing location in the car or 55 m before it in the van. The pedestrian waits if traffic blocks the way. To try the approach again, pause and choose **Retry pedestrian practice**.

## Practise the test centre manoeuvres

Select **Guided practice → Route & parking** and tick the centre’s three-point turn and parking option. Confirm the route and start driving. The [practice map](preview/parking.jpg) shows the car in red, the active area in green and the next target as a gold dot. The yellow line is solid for forward travel and dashed for reverse. Watch the distance count down on straight approaches. The dot guides the centre of the vehicle. The test checks the whole vehicle when you park. Press **G** or tap the camera for an overhead view. Mock tests hide the map, overhead view and step-by-step hints.

1. Drive past the dashed line into the cone lane. At the dot, turn right across the lane. Stop, select reverse and steer left. Stop again, select a forward gear and steer right to straighten on the return side. Stay inside the kerbs. The prompt changes to parking when the simulator recognises the turn.
2. Drive past the opening on your left to the gold dot. If you select R too early, stop and select D or first gear to finish the approach. At the dot, check behind and reverse into the designated bay. You can pause while reversing. Driving forward again ends the attempt.
   - **Happy Valley · private car** — steer left as you reverse, then steer right to bring the front into the S-bay. Stop with the whole car inside the white lines.
   - **So Kon Po · light goods** — reverse left, then straighten and back into the perpendicular L-bay. Keep both sides inside the lines and the entire rear edge in the one-metre yellow strip.
3. Stop to complete parking and select **Start road test**. For separate parking practice, press **Esc** in guided or free practice and select the parking exercise. **Retry parking** resets just that exercise and marks the run assisted.

If you entered the yard during a drive, **Return to road checkpoint** takes you back near where you paused. The simulator can place you slightly farther back to avoid an obstruction. The vehicle starts stationary with the handbrake on. Your earlier assessment notes stay with the drive. Manual touch controls in the yard show R, N, 1 and 2. All forward gears return on the road.

The [Transport Department guide, pages 10–11](https://www.td.gov.hk/filemanager/en/publication/guide%20to%20private%20car%20and%20light%20goods%20vehicle%20driving%20test_eng_202511.pdf#page=10) describes the manoeuvres and stopping criteria. [Fai Sir’s chapters 80 and 81](https://www.hkfaisir665.com/members/video?ecbc848c_page=4) identify the S and L exercises. [Tak On Driving School](https://www.driving.com.hk/exam-routes-hongkong) describes the So Kon Po sequence.

The practice yards are separate, level reconstructions. The bay positions, widths, cone spacing and approach distances are estimates. The simulator does not assess every observation, steering movement or the So Kon Po slope start in the yard.

## Driving

For moving off (開車), moving out (駛出) and moving back in (駛入), tap the side mirror, blind-spot and indicator buttons in any order. Use the right side for starting and moving out, and the left for moving back. The van does not require a left blind-spot check for scoring. A short tap completes a glance automatically. Let the driver finish turning before requesting another check. Selecting another view too quickly can interrupt the first glance before it counts.

On phones, drive in landscape. If automatic rotation is unavailable, turn the phone sideways to continue. Use your left thumb to steer on the horizontal bar. Slide farther from the centre to turn more sharply. Release to straighten. Use your right thumb on Gas or Brake at the same time. Press low for gentle pressure, slide up for more, then lift to release. Tap a mirror or blind-spot button for a quick glance or hold it to keep looking. The centre mirror button sits beside the sound control. In overhead view the side buttons register checks while the camera stays overhead.

Complete the checks before the simulator scores the movement. Mirror and blind-spot checks remain valid for 5 and 4 seconds when starting, or 7 and 6 seconds when passing. Passing also accepts taps during the initial lateral movement. Junction turns have separate timing rules. These are simulator settings.

On the return to the test centre, slow down as the remaining distance counts down. When the flag and **Stop here to finish** appear, stop on the road to open the drive report. The finish area starts 10 m before the route endpoint and extends up to 12 m beyond it, limited by the mapped road. To end a drive early, press **Esc** and choose **End drive & view report**.

In the cockpit, press **Q** to look towards the [left door mirror](preview/left-mirror.jpg), **E** for the [right door mirror](preview/right-mirror.jpg) or **X** for the [centre mirror](preview/rear-mirror.jpg). The driver turns a little farther towards the passenger side. The door mirrors stay to either side, and a glance up brings the centre mirror into view. Release to look ahead. On phones the mini-map hides during right mirror checks to keep the glass clear. Selecting **R** opens a separate reversing camera with parking guides. It moves out of the way during a mirror or shoulder check.

| Input | Action |
| --- | --- |
| W / S, up / down | Accelerate / brake |
| A / D, left / right | Steer |
| Shift | Depress the clutch. Release progressively with keyboard smoothing |
| B + W | Hold the bite point with gentle throttle. Release B and keep W held to pull away |
| 1–6, N, R, P | Manual gears, neutral, reverse, automatic park. 1 selects Drive on an automatic |
| Space, I | Handbrake, restart after stalling |
| Q, E, X | Left, right and centre mirror. Hold to stay focused on the mirror. |
| Shift + Q / E | Shoulder check. Both vehicles turn about 111° to either side |
| Drag the windscreen | Look around with a mouse or touch. Release to centre. |
| Page Up / Page Down | Look up or down. A standard gamepad’s right stick also works if its vertical axis is free. |
| Z, C, V | Left signal, right signal, cancel |
| H, F | Hazard lights, flash headlights |
| M, G, Esc | Map, camera in practice, pause |

Manuals start in first with the clutch depressed. The [clutch meter](bite-hold.jpg) marks the simulated bite point. Hold **B** or the on-screen **Bite** button to stay there. Digital clutch release slows through the engagement zone at low speed.

[Clutch assist](manual-setup.jpg) is on by default for practice. It operates the clutch for gear changes and low-speed braking, and marks the drive as assisted. With assist off or during a mock test, hold **Shift** when selecting a gear and before stopping. A calibrated clutch pedal gives direct control. A controller with [analogue triggers](https://developer.mozilla.org/en-US/docs/Web/API/GamepadButton/value) can make throttle and brake pressure easier to adjust. See Controls for mapping and calibration.

The separate launch and release behaviour follows the approach in [BeamNG's manual gearbox documentation](https://docs.beamng.com/modding/vehicle/vehicle_system/controller/main/vehiclecontroller/shiftlogic-manualgearbox/). Bite points and release rates are tuned for the simulator.

## Practise a tight left turn

Select **Private car → Route & parking → Street landmarks → Uphill left · Hawthorn Road → Practise this turn · Guided**. The car starts with the handbrake on, about 27 m before the turn from Holly Road (冬青道) into Hawthorn Road (荷塘道). Check for traffic, use **Z** to signal left, and release the handbrake with **Space**. Use **Esc → Retry this turn** for another attempt. **Tight left · Blue Pool Road** offers the same shortcut. These assisted starts skip the yard and do not qualify for a mock pass.

See the [approach](holly-approach.jpg), [mid-turn position](hawthorn-turn.jpg) and [uphill exit](hawthorn-exit.jpg). The inside kerb is an approximation fitted to the junction. The driving model checks the wheels against the same kerb outlines used to draw the road.

## Check a street before driving

In **Route & parking**, click a point on the elevation chart or choose **Next yellow box** to move to about 12 m before the next crossing on the practice lane. **Driver view** shows a stationary preview with pedestrians. Choose **Next crossing** to move to about 13 m before the next signalised or zebra crossing. This opens a staged view of a pedestrian crossing the street. The preview leaves your driving session untouched. Switch to **Overhead** to see the painted footprint. The same junction can appear twice if the route passes it twice. Compare the [Leighton Road approach](leighton-driver.jpg) and [overhead view](leighton-overhead.jpg).

**Google Street View** opens a [Maps URL](https://developers.google.com/maps/documentation/urls/get-started#street-view-action) in a new tab. During a drive press **M** to use the car’s position and heading. After selecting a different point, choose **My car** to return. Opening Street View sends the simulated location and bearing to Google. The closest panorama may be on another road or from a different year. The simulator keeps the imagery separate and uses its own geometry and materials.

For an optional inline viewer, enable the [Maps Embed API](https://developers.google.com/maps/documentation/embed/embedding-map). Restrict a browser key to that API and your HTTP referrers. Set `VITE_GOOGLE_MAPS_EMBED_KEY` in `.env.local`, then restart Vite or rebuild. This value is visible in the client bundle. The frame loads on request and asks for an outdoor panorama within 20 m. The external link remains available if no panorama loads.
