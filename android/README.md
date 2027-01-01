# Starlight for Android

This APK runs the same mixer as the website on Android 8 or newer with a
current Android System WebView. The app bundles the mixer and its assets, so
a fresh install can start in airplane mode. Browser and APK storage are
separate, so saved mixes stay in the installation that created them.

## Build and install a test copy

Use Bash with Node as specified in the root README, a JDK (tested with 17),
`zip`, `unzip`, `diff` and the Android SDK. Set `ANDROID_HOME` to the SDK
directory and include the JDK and Android command-line tools on your PATH.
From the repository root, run

```sh
sdkmanager "platforms;android-35" "build-tools;35.0.0" "platform-tools"
npm ci
npm run build:apk
adb install -r "android/build/starlight-$(node -p "require('./package.json').version")-debug.apk"
```

The script builds the site and packages it with the SDK tools directly. To
package a production build you just made, use `bash android/build.sh --from-dist`.
It checks the app version, verifies the APK signature and alignment, tests the
archive, and compares every bundled asset with the staged files from `dist/`.
Both build variants skip only the website's top-level `dist/download/` directory,
which can contain the APK itself and its checksum.

The app ID is `rest.starlight.app`. The version comes from `package.json`.
The version code uses major × 1,000,000 + minor × 1,000 + patch. A local Android
debug key signs the test build. Hosted CI runners generate fresh test keys
for each `starlight-android-debug` artifact. Test your own builds on a separate
device or emulator. An unrelated signing key blocks in-place updates, and
uninstalling the previous copy erases its mixes.

## Sign and verify a public release

On the maintainer's signing machine, use a trusted checkout and the tested
web build. Set `STARLIGHT_SIGNING_DIR` to the private directory outside the
repository. The release step needs no network connection.

```sh
STARLIGHT_SIGNING_DIR=/path/to/private/directory bash android/build.sh --from-dist --release
apk="android/build/starlight-$(node -p "require('./package.json').version")-release.apk"
apksigner verify --verbose --print-certs "$apk"
apksigner lineage --in "$apk" --print-certs
aapt2 dump permissions "$apk"
```

The release build refuses debuggable APKs. It checks the app ID and allows
only the foreground service and media playback permissions. It also verifies
the two public certificate fingerprints pinned in `sign-release.sh`.

- Android 8.0 and 8.1 (API 26–27) use the original v2 signer from the
  distributed 0.21.0 APK.
- Android 9 and newer (API 28+) use the dedicated Starlight release key
  with v3 proof of rotation. The original signer authorizes the transfer of
  installed data. This lets Android update an installation from that signer
  without deleting its saved mixes.

Test the upgrade by saving a mix in the previous distributed APK, running
`adb install -r "$apk"` and reopening the saved mix. If Android reports a
signature mismatch, check the installed build's origin before uninstalling.

Keep the two PKCS#12 keystores (`legacy.p12`, `release.p12`), their respective
single-line password files (`legacy.pass`, `release.pass`) and the SDK's
`lineage` file private. Restrict the directory to its owner (0700) and files
to 0600. Keep encrypted offline backups of the keystores and lineage, store
the passwords separately in a password manager, and test a restore. Protect
the original legacy key wherever it still exists. Never include signing
material in source archives, CI artifacts or site uploads.

## Publish a verified download

After signing and verification, the release build records the version,
file size and SHA-256 in `android/release.json`. It retains the previous
record in `android/previous-release.json` so recently cached guides can
still download that version during an update. Rebuild the website using
those details and test the exact package before publishing.

```sh
version="$(node -p "require('./package.json').version")"
apk="android/build/starlight-$version-release.apk"
npm run build
node scripts/stage-release.mjs "$apk"
```

Commit the metadata with the release changes. Keep the binary in the
separate `android-releases` branch. Use a clean worktree to add the
versioned file before pushing the source commit to main.

```sh
git fetch origin android-releases
git worktree add --detach ../starlight-apks origin/android-releases
file="starlight-$version.apk"
cp "$apk" "../starlight-apks/$file"
git -C ../starlight-apks add "$file"
git -C ../starlight-apks commit -m "Starlight $version signed Android installer"
git -C ../starlight-apks push origin HEAD:android-releases
git worktree remove ../starlight-apks
node scripts/stage-release.mjs
```

On Pages, `node scripts/stage-release.mjs` fetches that asset and compares
the byte count and hash with the committed values. A mismatch stops the
deployment. The public link is `/download/starlight-<version>.apk`.
Always use a fresh version for a new binary. Verify the public file
against the signed local file after deployment.

## Runtime

- `LocalAssets` serves packaged files on the app-only origin
  `https://appassets.androidplatform.net` so worklets run in a secure context.
  Missing assets return 404. The APK requests no Internet permission. The
  web service worker and update checks are skipped inside the APK.
- `MainActivity` keeps the mixer mounted through rotation, visits to the legal pages,
  listening guides and Back. The reader opens local documents without JavaScript.
  Choosing a scene sends its ID to the mixer and opens it paused.
  Back dismisses an open dialog or navigates the reader first, then sends
  the task to the background. External HTTPS links open in a browser. Drift
  mode can keep the screen on while the app is visible.
- `PlaybackService` runs in the foreground while a mix plays. The media
  session and notification share the current title and cover. Android 13
  and later use `PlaybackState` to build the controls. Earlier releases
  use the actions in `Notification.MediaStyle`. Both let you skip back,
  pause or resume, skip ahead and stop the mix. Continuous soundscapes
  have no seek bar. On variable-volume devices the expanded controls
  include a speaker button. It requests Android’s media volume slider for
  the current output without changing the level. The OS controls which
  buttons and panels are available when locked. Tapping the card returns
  to the existing player.
  During a pause, the activity keeps a connection to the session and
  the service leaves the foreground.
- The web player calls `StarlightAndroid.playback(title, playing, active,
  artwork, subtitle, color)`. The last two arguments carry the scene
  description or mix layers and the painting’s 24-bit RGB sky colour.
  The cover must be a bundled WebP under `assets/`. The service
  decodes a 512×512 cover on a worker thread and ignores stale results.
  A skip publishes the new painting and labels together. Android gets
  the same square crop as album art and as
  the large icon on a colourised media notification. Android version,
  device manufacturer and lock-screen settings determine whether the
  player shows a full backdrop, a thumbnail or a colour drawn from the art.
  Android 13 and later usually draw their own play and skip icons.
  The notification supplies Starlight’s icons for players that use them.
  Android sends `previous`, `play`, `pause`, `next` or `stop` via the
  `starlight-media` event. A headphone disconnect pauses playback. The web
  engine owns synthesis, interruptions and timer expiry. Stopping the mix
  or removing the task releases the service. A process kill ends playback.
- Android battery policies and the installed WebView can affect background
  playback. Test a locked-screen session on the target phone before shipping.

## Verify a change

`npm run test:e2e -- android.spec.ts` exercises the web side with a simulated
Android host and no browser media session. On a device, launch in airplane mode,
play a scene and a generated loop, lock the screen and use transport controls.
Check the notification title and artwork after a rapid sequence of skips,
changing a scene's painting and playing a saved mix with its own cover.
Pause, resume and return to the same mixer by tapping the card.
Expand the player and tap the speaker. Check that the media volume
panel appears and the level stays unchanged until you move the slider.
Check a headphone disconnect, a short sleep timer, Back in drift mode and in
both legal pages, a license link and a saved mix after relaunch. Check that the media session
goes away when playback stops.
