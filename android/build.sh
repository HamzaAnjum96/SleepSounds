#!/usr/bin/env bash
# Small SDK-only build. No provisioned signing credentials or remote resources.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
tools="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
if [[ ! -x "$tools/aapt2" || ! -f "$jar" ]]; then
  echo 'Set ANDROID_HOME to an SDK with platforms;android-35 and build-tools;35.0.0' >&2
  exit 1
fi
case "${1:-}" in
  '') npm run build ;;
  --from-dist) test -f dist/index.html && test -f dist/icon-512.png || {
    echo 'Build the web app with npm run build first.' >&2
    exit 1
  } ;;
  *) echo 'Usage: android/build.sh [--from-dist]' >&2; exit 1 ;;
esac

version="$(node -p "require('./package.json').version")"
if ! grep -Fq "const VERSION = '$version'" dist/sw.js; then
  echo 'dist is missing or has a different version. Run npm run build.' >&2
  exit 1
fi
code="$(node -e '
  const [major, minor, patch] = require("./package.json").version.split(".").map(Number);
  if (!(minor < 1000 && patch < 1000)) process.exit(1);
  console.log(major * 1000000 + minor * 1000 + patch);
')"
out=android/build
mkdir -p "$out"
work="$(mktemp -d "$out/work.XXXXXX")"
trap 'rm -rf "$work"' EXIT
cp -R android/res "$work/res"
mkdir "$work/res/drawable-nodpi" "$work/classes"
cp dist/icon-512.png "$work/res/drawable-nodpi/moon.png"

"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$jar" --manifest android/AndroidManifest.xml \
  --version-name "$version" --version-code "$code" -A dist \
  --java "$work" -o "$work/base.apk" "$work/resources.zip"
javac --release 8 -encoding UTF-8 -cp "$jar" -d "$work/classes" \
  android/src/rest/starlight/app/*.java "$work/rest/starlight/app/R.java"
"$tools/d8" --lib "$jar" --min-api 26 --output "$work" "$work"/classes/rest/starlight/app/*.class
(cd "$work" && zip -q -0 base.apk classes.dex)
"$tools/zipalign" -p 4 "$work/base.apk" "$work/aligned.apk"

# A per-developer key lets rebuilds on this machine update the same installation.
keydir="${ANDROID_USER_HOME:-$HOME/.android}"
key="$keydir/debug.keystore"
if [[ ! -f "$key" ]]; then
  mkdir -p "$keydir"
  keytool -genkeypair -keystore "$key" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname 'CN=Android Debug,O=Android,C=US' >/dev/null
fi
apk="$out/starlight-$version-debug.apk"
"$tools/apksigner" sign --ks "$key" --ks-key-alias androiddebugkey --ks-pass pass:android \
  --key-pass pass:android --v4-signing-enabled false --out "$apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c -p 4 "$apk"
unzip -tq "$apk"
unzip -q "$apk" 'assets/*' -d "$work/verify"
diff -qr dist "$work/verify/assets"
echo "$apk"
