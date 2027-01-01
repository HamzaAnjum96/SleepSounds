#!/usr/bin/env bash
# Invoked by build.sh after zipalign. Never generate or replace a release key.
set -euo pipefail
tools="$1"
signing="$2"
input="$3"
apk="$4"

# Check the compiled package and its complete permission list before signing.
"$tools/aapt2" dump permissions "$input" | diff -u /dev/fd/3 - 3<<'EXPECTED'
package: rest.starlight.app
uses-permission: name='android.permission.FOREGROUND_SERVICE'
uses-permission: name='android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'
EXPECTED

# Android 8 uses the original v2 signer. Android 9+ uses v3 proof of rotation.
"$tools/apksigner" sign --debuggable-apk-permitted false --v4-signing-enabled false \
  --lineage "$signing/lineage" --rotation-min-sdk-version 28 \
  --ks "$signing/legacy.p12" --ks-key-alias starlight-legacy --ks-pass "file:$signing/legacy.pass" \
  --next-signer \
  --ks "$signing/release.p12" --ks-key-alias starlight-release --ks-pass "file:$signing/release.pass" \
  --out "$apk" "$input" </dev/null

# Pin both public certificates and verify each Android version range independently.
legacy=4879e970a06e8f7128a466fb0ac80a1e2fcdd554ce24a13a044f3898451ac9fd
release=4980cb859f91192b0aad3d4e3bda0df00005c7874c2ec3e70666002abc97ded1
verify_signer() {
  local expected="$1" found
  shift
  found=$("$tools/apksigner" verify --print-certs "$@" "$apk" | awk '/certificate SHA-256 digest:/ {print $NF}')
  if [[ "$found" != "$expected" ]]; then
    echo 'Unexpected Starlight signing certificate.' >&2
    exit 1
  fi
}
verify_signer "$legacy" --min-sdk-version 26 --max-sdk-version 27
verify_signer "$release" --min-sdk-version 28
history=$("$tools/apksigner" lineage --in "$apk" --print-certs)
if [[ "$history" != *"$legacy"*'Has installed data capability: true'*"$release"* ]]; then
  echo 'APK signing lineage does not authorize an in-place update.' >&2
  exit 1
fi
