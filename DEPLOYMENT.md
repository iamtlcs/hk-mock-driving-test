# Build and deploy DriveHK

[README](README.md) · [Vercel](https://drivehk.vercel.app/) · [GitHub Pages](https://iamtlcs.github.io/hk-mock-driving-test/)

Both hosts serve a static site. The browser runs Unity, renders the street and simulates driving. Both builds use the player committed in `public/unity/`, so neither host needs a Unity installation or licence.

| Change | Local build | Files to commit |
| --- | --- | --- |
| React, TypeScript, route data or public landmarks | `npm run build` | Changed source and associated data |
| Unity scripts, shaders, scene, settings or source textures | `npm run build:unity` | Source and any changed files in `public/unity/` |
| Hosting or asset paths | Both `npm run build` and `npm run build:pages` | Configuration, workflow and application changes |

## 1. Build locally

Use Node.js 24 and run `npm ci` from the repository root. Run `npm run dev` for local development.

For Unity changes, activate Unity 6000.7.0f1 with Web Build Support and close the project in the editor. Run `npm run build:unity`. On Windows or WSL the script looks in the default Windows Unity Hub installation. Set `UNITY_EDITOR` to the executable path if installed elsewhere.

The [batch script](scripts/build-unity.mjs) converts the source textures, runs `Demo.Web` and checks the success marker in `UnityWebBuild.log`. It validates the generated player and copies these files together into `public/unity/` before building the site.

- `Web.loader.js` starts Unity.
- `Web.framework.js` connects the app to Unity.
- `Web.wasm` contains the compiled runtime and game code.
- `Web.data` contains the packaged scene assets.

See [Unity instructions](unity-demo/README.md) for manual editor builds. Keep generated `dist/` and Unity caches out of Git.

## 2. Test before publishing

Run `npm test` and `npm run test:routes`. To test the compiled physics, start `npm run dev` on port 5173 and run `npm run test:unity-routes` in another terminal. Install Chromium once with `npx playwright install chromium` or set `EDGE=1` on Windows.

For the production browser suite, run `npm run build`, start `npm run preview -- --port 4173` and run `npm run test:browser` in another terminal. To test the Pages build, run `npm run build:pages` and serve the output under a project subdirectory. Both builds replace `dist/`.

Review the staged changes, including the player files if Unity changed. Check that the dependency audit passes before publishing.

## 3. Deploy to Vercel

Connect the repository to Vercel with root `./`, production branch `main` and the Vite preset. Leave overrides off so [vercel.json](vercel.json) controls installation, build, output and headers. A push to `main` triggers production deployment. Verify the commit in Vercel’s Deployments tab.

Web Analytics and Speed Insights require their dashboard settings. Managed bot protection is configured in the Vercel Firewall. The installed BotID package has no server endpoint to verify in this static app. No environment variables are required for driving. The optional `VITE_GOOGLE_MAPS_EMBED_KEY` enables inline Street View on builds that receive it.

## 4. Deploy to GitHub Pages

Set **Settings → Pages → Source** to **GitHub Actions** once. The [Pages workflow](.github/workflows/pages.yml) runs when a release is published or when started manually. Ordinary pushes leave Pages on its previous version.

For a manual deployment, open **Actions → Deploy DriveHK to GitHub Pages → Run workflow**, choose the branch and run it. Alternatively, use the authenticated GitHub CLI from the repository root.

```sh
gh workflow run pages.yml --ref main
gh run list --workflow pages.yml --limit 1
```

The workflow runs `npm ci` and `npm run build:pages` on the selected revision, uploads `dist/` and deploys it to the `github-pages` environment. Release builds use the release tag. No ZIP attachment is needed. Pages uses relative asset URLs and omits Vercel telemetry.

## 5. Verify and recover

Open the deployed site, start a drive and check the road, mirrors and buildings. In the browser Network panel, verify that the four Unity files load and that `Web.wasm` returns `application/wasm`. Browser history and replays are separate on the two hostnames.

| Symptom | Check |
| --- | --- |
| Unity batch build fails | Read `UnityWebBuild.log`, check the editor path, active licence and Web Build Support, then close any open project instance. |
| Player fails to initialise | Check the four files came from the same build. Verify the response bodies are not HTML error pages. |
| Missing landmarks on Pages | Confirm requests include `/hk-mock-driving-test/landmarks/` and the workflow used the Pages build. |
| Pages deploy is waiting | Inspect the Actions run and any approval rules on the `github-pages` environment. |

To roll back, restore a known-good deployment in Vercel or revert the affected commits on `main`. For Pages, manually dispatch the workflow at a known-good tag with `gh workflow run pages.yml --ref TAG`, replacing `TAG` with a tag containing the workflow.
