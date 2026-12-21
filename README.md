# DriveHK

DriveHK is a desktop browser simulator for practising Hong Kong driving tests. Drive a **Class 1 private car** in Happy Valley or a **Class 2 light goods vehicle** in So Kon Po. Both offer manual and automatic transmission.

Choose **Guided practice** for prompts, **Free practice** for retries, or **Mock test** for a simulated assessment.

> **For familiarisation only.** The routes are reconstructions based on data and rules available on 21 December 2026. Conditions may have changed. DriveHK is unofficial and cannot predict or guarantee a pass.

## Run locally

You'll need Node.js 24, npm and a desktop browser with WebGL 2. No account or API key is required.

```sh
npm ci
npm run dev
```

Open the URL shown in the terminal, usually [localhost:5173](http://localhost:5173). Choose your vehicle, transmission and mode, then select **Start driving**.

## Basic controls

- **W / S** to accelerate or brake, **A / D** to steer.
- **Space** to apply or release the handbrake.
- **Z / C** to signal left or right, **V** to cancel.
- **Esc** to pause or choose **End drive & view report**.

[Driving guide and full controls](docs/driving.md) · [Simulation and data sources](docs/reference.md) · [Artwork credits](ARTWORK.md)
