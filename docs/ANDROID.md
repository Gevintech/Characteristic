# Android app (APK)

The Android app is the same web app, packaged with [Capacitor](https://capacitorjs.com) 9 (MIT). Every file (the 3D art and the Stockfish WASM) is bundled inside the APK, so it works with no internet.

## Getting the APK on your phone

1. Push to `main`. The **Android APK** workflow (`.github/workflows/android.yml`) runs on GitHub's servers and takes about 5–10 minutes.
2. In the GitHub app or on github.com, open the repo, then **Releases → "Rookery Chess … (Android)"**, and tap the `.apk` file.
   The APK is also attached to each workflow run under *Artifacts*, as a zip.
3. Open the downloaded file. Android will ask you to allow installs from your browser or Files app. Allow it, then tap **Install**.

Each build has a higher version number, so a new APK installs **over** the old one and keeps your games and puzzle rating. One exception: if the debug signing key is ever lost (see below), you would have to uninstall the old app once.

## Signing

- **By default the APK is signed with a debug key.** This is fine for installing on your own phones, but Google Play does not accept it. The workflow keeps that key in the GitHub Actions cache, so it stays the same between builds. If the cache is unused for 7 days it expires, and the next build gets a new key.
- **For a proper release key (needed for Google Play):** add these four repository secrets in GitHub → Settings → Secrets and variables → Actions. The workflow then builds a signed release APK instead:
  - `ANDROID_KEYSTORE_BASE64` (the keystore file, base64-encoded)
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`

  Never commit the keystore or its passwords.

## How it is wired

- `npm run build:android` builds the web app with `CAPACITOR=1`, which leaves out the PWA service worker because the files are already local. It then runs `cap sync android`, which copies `dist/` into `android/app/src/main/assets/public` (generated, and not committed).
- `src/services/native.js` handles the hardware back button. It closes an open dialog first, then goes back a screen, and exits the app only from the home screen.
- `capacitor.config.json` sets the app id (`com.gevintech.rookerychess`), the name and dark system bars.
  Change the app id **before** publishing to Google Play, because it cannot be changed afterwards.
- Icons and splash screens come from `scripts/make-android-icons.mjs` (run `npm run android:icons`).
- The Capacitor CLI needs **Node 24+**.

## Status

The Android project has not yet been compiled. This development container cannot reach Google's Android download servers. The first real build happens in the GitHub workflow, and it has not been tested on a phone yet.
