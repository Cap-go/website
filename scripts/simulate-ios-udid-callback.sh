#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-https://capgo.app}"
PROFILE_URL="${BASE_URL}/api/tools/ios-udid-finder/profile"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

profile_path="${TMP_DIR}/profile.mobileconfig"
curl -fsSL "$PROFILE_URL" -o "$profile_path"

challenge="$(grep -aEo 'callback\?challenge=[0-9a-f-]{36}' "$profile_path" | head -n1 | cut -d= -f2)"
if [[ -z "$challenge" ]]; then
  echo "Could not read challenge from profile at $PROFILE_URL" >&2
  exit 1
fi

plist="${TMP_DIR}/device.plist"
cat >"$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>UDID</key>
  <string>00008110-001A2B3C4D5E6F7G</string>
  <key>DEVICE_NAME</key>
  <string>curl-simulated-iPhone</string>
  <key>PRODUCT</key>
  <string>iPhone15,2</string>
  <key>VERSION</key>
  <string>18.2</string>
  <key>SERIAL</key>
  <string>SN-CURL-TEST</string>
  <key>CHALLENGE</key>
  <string>${challenge}</string>
</dict>
</plist>
PLIST

body="${TMP_DIR}/body.bin"
printf -- '--BoundaryCapgoCurl\r\nContent-Disposition: form-data; name="DEVICE_LIST"\r\nContent-Type: application/x-apple-aspen-config\r\n\r\n' >"$body"
cat "$plist" >>"$body"
printf -- '\r\n--BoundaryCapgoCurl--\r\n' >>"$body"

callback_url="${BASE_URL}/api/tools/ios-udid-finder/callback?challenge=${challenge}"
headers="${TMP_DIR}/headers.txt"

curl -fsS -D "$headers" -o /dev/null \
  -X POST \
  -H 'Content-Type: multipart/form-data; boundary=BoundaryCapgoCurl' \
  --data-binary @"$body" \
  "$callback_url"

status="$(awk 'toupper($1) ~ /^HTTP/ { code=$2 } END { print code }' "$headers")"
location="$(awk -F': ' 'tolower($1)=="location" { print $2 }' "$headers" | tr -d '\r')"

echo "Profile URL: $PROFILE_URL"
echo "Callback HTTP status: ${status:-unknown}"
echo "Location: ${location:-<missing>}"

if [[ "$status" != "301" ]]; then
  echo "Expected HTTP 301 redirect to the result page." >&2
  exit 1
fi

if [[ "$location" != *"/tools/ios-udid-finder/result/?p="* ]]; then
  echo "Unexpected redirect location." >&2
  exit 1
fi

echo "Simulated iPhone POST succeeded."
