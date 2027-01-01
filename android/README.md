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
- `PlaybackService` runs in the foreground while a mix plays. Android media
  controls send play, pause and stop to the existing player. A headphone
  disconnect pauses playback. The web engine still owns audio synthesis,
  interruptions and timer expiry. Stopping the mix or removing the task
  releases the service. A process kill ends playback.
- Android battery policies and the installed WebView can affect background
  playback. Test a locked-screen session on the target phone before shipping.

## Verify a change

`npm run test:e2e -- android.spec.ts` exercises the web side with a simulated
Android host and no browser media session. On a device, launch in airplane mode,
play a scene and a generated loop, lock the screen and use transport controls.
Check a headphone disconnect, a short sleep timer, Back in drift mode and in
both legal pages, a license link and a saved mix after relaunch. Check that the media session
goes away when playback stops.
