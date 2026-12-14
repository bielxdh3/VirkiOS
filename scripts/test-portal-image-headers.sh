#!/bin/sh
# Build the portal image and verify the headers it serves. Usage: sh scripts/test-portal-image-headers.sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
suffix=${GITHUB_RUN_ID:-local}-$$
image="virki-portal-header-test:$suffix"
name="virki-portal-header-test-$suffix"
failures=0

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT

pass() { printf 'ok   %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; failures=$((failures + 1)); }

docker build --file "$root/app/Dockerfile" --tag "$image" "$root/app"
issuer_origin="https://issuer.example.test"
docker run -d --name "$name" -p 127.0.0.1::8080 -e NGINX_ENTRYPOINT_QUIET_LOGS=1 -e OIDC_ISSUER_ORIGIN="$issuer_origin" "$image" >/dev/null
port=$(docker port "$name" 8080/tcp | head -n 1 | sed 's/.*://')
url="http://127.0.0.1:$port/"

headers=
i=0
while [ "$i" -lt 60 ]; do
  if headers=$(curl -fsSI --max-time 2 "$url" 2>/dev/null); then
    break
  fi
  i=$((i + 1))
  sleep 0.5
done
if [ -z "$headers" ]; then
  docker logs "$name" 2>&1 | tail -20
  echo "portal image did not serve the home page"
  exit 1
fi

value() {
  printf '%s\n' "$1" | grep -i "^$2:" | head -n 1 | tr -d '\r' | sed 's/^[^:]*: *//'
}
check_header() {
  got=$(value "$headers" "$1")
  [ "$got" = "$2" ] && pass "$1 = $2" || fail "$1 expected '$2', got '$got'"
}

check_header X-Frame-Options SAMEORIGIN
check_header X-Content-Type-Options nosniff
check_header Referrer-Policy strict-origin-when-cross-origin
check_header X-Permitted-Cross-Domain-Policies none
check_header Cross-Origin-Resource-Policy same-site
check_header Cross-Origin-Opener-Policy same-origin
check_header Cross-Origin-Embedder-Policy require-corp

expected_csp=$(sed -n 's/^[[:space:]]*add_header Content-Security-Policy "\([^"]*\)" always;$/\1/p' "$root/app/nginx.conf" | head -n 1 | sed "s|\${OIDC_ISSUER_ORIGIN}|$issuer_origin|g")
actual_csp=$(value "$headers" Content-Security-Policy)
if [ -n "$expected_csp" ] && [ "$actual_csp" = "$expected_csp" ]; then
  pass "Content-Security-Policy matches app/nginx.conf"
else
  fail "Content-Security-Policy did not match app/nginx.conf"
fi

[ -z "$(value "$headers" Strict-Transport-Security)" ] \
  && pass "HSTS is omitted on direct HTTP" \
  || fail "HSTS must be omitted on direct HTTP"

[ "$failures" -eq 0 ] && echo "all portal image header checks passed" || { echo "$failures portal image header check(s) failed"; exit 1; }
