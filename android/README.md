# starlight for Android

This APK runs the same mixer as the website on Android 8 or newer with a
current Android System WebView. The whole production build is bundled. A fresh
install can start in airplane mode. Browser and APK storage are separate, so
saved mixes stay in the installation that created them.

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
archive, and compares every bundled asset with `dist/`.

The app ID is `rest.starlight.app`. The version comes from `package.json`.
The version code uses major × 1,000,000 + minor × 1,000 + patch. A local Android
debug key signs the test build. Updates must use the same signing key to keep
the installed app's storage. Changing keys normally requires uninstalling the
previous copy, which erases its mixes. Keep signing material out of the
repository and use a separately managed release key for distribution.

The CI check job also produces a `starlight-android-debug` artifact. Hosted
runners generate fresh test keys. Use your own consistent local key to test
updates over an existing installation.

## Runtime

- `LocalAssets` serves packaged files on the app-only origin
  `https://appassets.androidplatform.net` so worklets run in a secure context.
  Missing assets return 404. The APK requests no Internet permission. The
  web service worker and update checks are skipped inside the APK.
- `MainActivity` keeps the mixer mounted through rotation, visits to the legal pages,
  and Back. Back dismisses an open dialog or navigates the legal reader first, then sends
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
