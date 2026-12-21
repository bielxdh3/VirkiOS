#!/bin/sh
# Smoke test of the portal and its sub-apps, against a running `docker compose up` stack.
# Usage: scripts/smoke-subapps.sh [base-url]   (default http://127.0.0.1:8473)
set -eu
BASE="${1:-http://127.0.0.1:8473}"
fail=0

# check <path> <expected sub-app marker or "-"> [grep pattern that must appear in the headers]
check() {
  path="$1"; app="$2"; want="${3:-}"
  headers=$(curl -sS -I -L --max-time 30 "$BASE$path" | tr -d '\r') || headers=""
  code=$(printf '%s\n' "$headers" | awk '/^HTTP\//{c=$2} END{print c}')
  ok=1
  [ "$code" = "200" ] || ok=0
  if [ "$app" != "-" ]; then
    printf '%s\n' "$headers" | grep -qi "^x-virki-sub-app: $app\$" || ok=0
  fi
  if [ -n "$want" ]; then
    printf '%s\n' "$headers" | grep -qiE "$want" || ok=0
  fi
  if [ "$ok" = 1 ]; then echo "ok   $path ($code)"; else echo "FAIL $path (HTTP $code)"; fail=1; fi
}

check_redirect() {
  path="$1"; expected="$2"
  headers=$(curl -sS -I --max-time 30 "$BASE$path" | tr -d '\r') || headers=""
  code=$(printf '%s\n' "$headers" | awk '/^HTTP\//{c=$2} END{print c}')
  location=$(printf '%s\n' "$headers" | awk 'tolower($1)=="location:"{print $2; exit}')
  if [ "$code" = "301" ] && [ "$location" = "$expected" ]; then
    echo "ok   $path -> $location ($code)"
  else
    echo "FAIL $path (HTTP $code, Location $location; expected $expected)"
    fail=1
  fi
}

check /                              -
check /cyberchef/                    cyberchef 'content-security-policy: .*tile\.openstreetmap\.org'
check /cyberchef/leaflet/leaflet.js  cyberchef
check /cyberchef/leaflet/leaflet.css cyberchef
check_redirect /pdf/merge-pdf /pdf-concat
check_redirect /pdf/compress-pdf /pdf-compressor
check_redirect '/pdf/compress-pdf.html?source=smoke' '/pdf-compressor?source=smoke'
check_redirect /pdf/linearize-pdf /pdf-linearize
check_redirect /pdf/validate-signature-pdf /pdf-signature-checker
check /omni/                         omnitools
check /whisper/                      whisper 'cross-origin-embedder-policy: require-corp'
check /whisper/models/ggml-tiny.bin  whisper

# The CyberChef bundle must no longer reference unpkg (served from the sub-app instead).
if curl -sS --max-time 60 "$BASE/cyberchef/assets/main.js" | grep -q 'unpkg.com'; then
  echo "FAIL /cyberchef/assets/main.js still references unpkg.com"; fail=1
else
  echo "ok   CyberChef bundle has no unpkg.com reference"
fi

exit "$fail"
