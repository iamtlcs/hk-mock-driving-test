# Build and deploy Hodgson

[README](README.md) · [Vercel](https://hodgson-driving-test.vercel.app/)

Vercel serves the static site. The browser runs Unity, renders the street and simulates driving. Vercel uses the player committed in `public/unity/`, so the build server needs no Unity installation or licence.

| Change | Local build | Files to commit |
| --- | --- | --- |
| React, TypeScript, route data or survey compiler | `npm run build` | Changed source and associated data |
| Unity scripts, shaders, scene, settings or source textures | `npm run build:unity` | Source and any changed files in `public/unity/` |
| Hosting or asset paths | `npm run build` | Configuration, workflow and application changes |

## 1. Build locally

Use Node.js 24 and run `npm ci` from the repository root. Run `npm run dev` for local development. Both the dev and production commands bake the two street surveys before Vite runs. Keep `src/generated/` out of Git. After changing the [Blender cabin](ARTWORK.md#blender-cabin), regenerate its meshes and rebuild Unity.

For Unity changes, activate Unity 6000.7.0f1 with Web Build Support and close the project in the editor. Run `npm run build:unity`. On Windows or WSL the script looks in the default Windows Unity Hub installation. Set `UNITY_EDITOR` to the executable path if installed elsewhere.

The [batch script](scripts/build-unity.mjs) converts the source textures, runs `Demo.Web` and checks the success marker in `UnityWebBuild.log`. It validates the generated player and copies these files together into `public/unity/` before building the site.

- `Web.loader.js` starts Unity.
- `Web.framework.js` connects the app to Unity.
- `Web.wasm` contains the compiled runtime and game code.
- `Web.data` contains the packaged scene assets.

See [Unity instructions](unity-project/README.md) for manual editor builds. Keep generated `dist/` and Unity caches out of Git.

## 2. Test before publishing

Run `npm test` and `npm run test:routes`. To test the compiled physics, start `npm run dev` on port 5173 and run `npm run test:unity-routes` in another terminal. Install Chromium once with `npx playwright install chromium` or set `EDGE=1` on Windows.

For the production browser suite, run `npm run build`, start `npm run preview -- --port 4173` and run `npm run test:browser` in another terminal.

Review the staged changes, including the player files if Unity changed. Check that the dependency audit passes before publishing.

## 3. Deploy to Vercel

Connect the repository to Vercel with root `./`, production branch `main` and the Vite preset. Leave overrides off so [vercel.json](vercel.json) controls installation, build, output and headers. Merging a pull request into [protected `main`](.github/rulesets/README.md) triggers production deployment. Verify the commit in Vercel’s Deployments tab.

Web Analytics and Speed Insights require their dashboard settings. Managed bot protection is configured in the Vercel Firewall. The installed BotID package has no server endpoint to verify in this static app. No environment variables are required for driving. The optional `VITE_GOOGLE_MAPS_EMBED_KEY` enables inline Street View on builds that receive it.

## 4. Verify and recover

Open the deployed site, start a drive and check the road, mirrors and buildings. In the browser Network panel, verify that the four Unity files and one route-specific `.bytes` file load and that `Web.wasm` returns `application/wasm`.

| Symptom | Check |
| --- | --- |
| Unity batch build fails | Read `UnityWebBuild.log`, check the editor path, active licence and Web Build Support, then close any open project instance. |
| Player fails to initialise | Check the four files came from the same build. Verify the response bodies are not HTML error pages. |
| Missing landmarks | Check that requests under `/landmarks/` return the expected files. |

To roll back, restore a known-good deployment in Vercel or open a pull request reverting the affected commits on `main`.

## Optional Google login and cloud history

1. Verify the database region in Supabase before enabling Hodgson. Singapore (`ap-southeast-1`) is the suggested [regional option](https://supabase.com/docs/guides/platform/regions) for Hong Kong. If the project is far away, [create a replacement](https://supabase.com/kb/troubleshooting/change-project-region-eWJo5Z) and migrate any existing data and settings before switching the Vercel integration. Retain the original project for rollback.
2. Apply the [migrations](supabase/migrations) and deploy the replay function using the steps below. This creates an owner-only read policy and an authenticated save function that prunes old drives in the same transaction. Each account keeps the newest 10 reports for up to 15 days and 3 replays for up to 7 days, ordered by server save time. Deleting an auth user cascades to their drives.
3. Follow the [Supabase Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google). Create a Google OAuth web client with the app origin and the exact callback URL from the Supabase Google provider settings (normally `https://<project-ref>.supabase.co/auth/v1/callback`). Put the Google client ID and secret in that provider and enable it. In Supabase Auth URL Configuration, set the production Site URL and allow the exact app root URL with its trailing slash. Allow a specific localhost or preview origin only when needed.
4. In the intended Vercel environment, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the same target project. Vite exposes these to browsers. Keep secret keys, service role keys, database passwords and Google client secrets out of Vite. Redeploy to pick up changes. Without these variables the site runs in guest mode.
5. Open History, sign in, finish a short drive and wait for saving to finish. Verify replay on another device, then sign out and check guest history. Guest drives remain on the original device. Cloud saves store a report (up to 1 MiB) and a gzip-compressed replay in the private `replays` bucket (up to 12 MiB). After transient failures, the browser retries after 2, 5 and 15 seconds. It checks for an existing session before repeating the upload. Pending backups are keyed by owner and drive start time in IndexedDB. The app removes them on confirmation, explicit discard, or when it finds a backup older than seven days at signed-in startup. Video downloads are generated locally.

Run `npm test` for the session retention and isolation checks in local PostgreSQL via PGlite. With Chromium installed and the Vite dev server running, use `node tests/cloud-auth.mjs` for a mocked Google redirect and `node tests/replay-video.mjs` for a canvas download. Run `node tests/pending-drives.mjs` against the Vite dev server for simulated network, account-switch and storage failures. These checks require no live credentials.

### Link the remote database

The repo includes the Supabase CLI as a development dependency. Run these commands from the repository root after `npm ci`. Complete login in your browser and choose the replacement project by reference.

```sh
npx supabase login
npx supabase projects list
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote --dry-run
```

Check the project and pending migrations before running `npx supabase db push --remote`. The storage migration immediately prunes sessions beyond the newest ten per account. If you already applied the SQL manually, reconcile migration history before pushing. The CLI link is local to this workspace and does not configure Vercel.

### Deploy private replay storage

After applying migrations, run these commands against the same linked project.

```sh
npx supabase functions deploy drive-replays --use-api
node scripts/replay-worker.mjs
```

The function checks the caller’s access token through Supabase Auth. It uploads a unique service-owned gzip file and saves the report using the caller’s permissions. Downloads require an active session row owned by the reader. The function also accepts a separate scheduler token generated in Vault. Keep gateway JWT verification disabled for this function only, as configured in `supabase/config.jsonc`.

Deploy the updated worker before applying the expiry migration so it skips report-only rows. Row policies deny expired report reads and replay downloads immediately. The hourly `expire-drives` job clears expired replay pointers and deletes expired reports at minute 12. The hourly `collect-replays` job uses the Storage API to remove up to 500 unreferenced files older than one hour, including failed uploads and deleted accounts. Check `cron.job_run_details` and the HTTP status in `net._http_response` when troubleshooting.

After deploying the web client with Storage support, run `node scripts/replay-worker.mjs --backfill`. This enables one legacy replay transfer per hourly run. The worker downloads and compares the uploaded bytes before atomically replacing the Base64 field with its path. Running the script without the flag pauses migration while keeping cleanup active. Older clients can still save inline recordings, but must refresh to read migrated ones.
