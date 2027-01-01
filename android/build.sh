#!/usr/bin/env bash
# Small SDK-only build. Only explicit releases use provisioned signing keys.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
tools="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
if [[ ! -x "$tools/aapt2" || ! -f "$jar" ]]; then
  echo 'Set ANDROID_HOME to an SDK with platforms;android-35 and build-tools;35.0.0' >&2
  exit 1
fi
variant=debug
from_dist=false
for arg in "$@"; do
  case "$arg" in
    --from-dist) from_dist=true ;;
    --release) variant=release ;;
    *) echo 'Usage: android/build.sh [--from-dist] [--release]' >&2; exit 1 ;;
  esac
done
if [[ "$variant" == release ]]; then
  : "${STARLIGHT_SIGNING_DIR:?Set STARLIGHT_SIGNING_DIR to the private release directory}"
  signing="$(cd "$STARLIGHT_SIGNING_DIR" && pwd -P)"
  if [[ "$signing/" == "$(pwd -P)/"* ]]; then
    echo 'Keep signing material outside the repository.' >&2
    exit 1
  fi
  for file in release.p12 release.pass legacy.p12 legacy.pass lineage; do
    if [[ ! -s "$signing/$file" ]]; then
      echo "Missing release signing file: $file" >&2
      exit 1
    fi
  done
fi
if [[ "$from_dist" == false ]]; then
  npm run build
elif [[ ! -f dist/index.html || ! -f dist/icon-512.png ]]; then
  echo 'Build the web app with npm run build first.' >&2
  exit 1
fi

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
mkdir "$work/res/drawable-nodpi" "$work/classes" "$work/assets"
cp dist/icon-512.png "$work/res/drawable-nodpi/moon.png"

# The website's download directory may contain this very APK and its checksum.
(
  shopt -s dotglob
  for item in dist/*; do
    [[ "$item" == dist/download ]] || cp -R "$item" "$work/assets/"
  done
)

"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$jar" --manifest android/AndroidManifest.xml \
  --version-name "$version" --version-code "$code" -A "$work/assets" \
  --java "$work" -o "$work/base.apk" "$work/resources.zip"
javac --release 8 -encoding UTF-8 -cp "$jar" -d "$work/classes" \
  android/src/rest/starlight/app/*.java "$work/rest/starlight/app/R.java"
"$tools/d8" --lib "$jar" --min-api 26 --output "$work" "$work"/classes/rest/starlight/app/*.class
(cd "$work" && zip -q -0 base.apk classes.dex)
"$tools/zipalign" -p 4 "$work/base.apk" "$work/aligned.apk"

apk="$work/signed.apk"
if [[ "$variant" == release ]]; then
  bash android/sign-release.sh "$tools" "$signing" "$work/aligned.apk" "$apk"
else
  # A per-developer key lets test builds update the same installation.
  keydir="${ANDROID_USER_HOME:-$HOME/.android}"
  key="$keydir/debug.keystore"
  if [[ ! -f "$key" ]]; then
    mkdir -p "$keydir"
    keytool -genkeypair -keystore "$key" -storepass android -keypass android \
      -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
      -dname 'CN=Android Debug,O=Android,C=US' >/dev/null
  fi
  "$tools/apksigner" sign --ks "$key" --ks-key-alias androiddebugkey --ks-pass pass:android \
    --key-pass pass:android --v4-signing-enabled false --out "$apk" "$work/aligned.apk"
fi
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c -p 4 "$apk"
unzip -tq "$apk"
unzip -q "$apk" 'assets/*' -d "$work/verify"
diff -qr "$work/assets" "$work/verify/assets"
dest="$out/starlight-$version-$variant.apk"
mv "$apk" "$dest"
if [[ "$variant" == release ]]; then
  # Only a fully verified release can update the public download details.
  node --input-type=module - "$version" "$dest" <<'JS'
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const [, , version, file] = process.argv;
const apk = readFileSync(file);
const sha256 = createHash('sha256').update(apk).digest('hex');
const prior = readFileSync('android/release.json', 'utf8');
if (JSON.parse(prior).version !== version) writeFileSync('android/previous-release.json', prior);
writeFileSync('android/release.json', JSON.stringify({ version, bytes: apk.length, sha256 }, null, 2) + '\n');
JS
fi
echo "$dest"
