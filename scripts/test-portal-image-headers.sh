#!/bin/sh
# Build the portal image and verify the headers it serves. Usage: sh scripts/test-portal-image-headers.sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
suffix=${GITHUB_RUN_ID:-local}-$$
image="virki-portal-header-test:$suffix"
name="virki-portal-header-test-$suffix"
configured_name="$name-configured"
default_name="$name-default"
invalid_name="$name-invalid"
failures=0

cleanup() {
  docker rm -f "$configured_name" "$default_name" "$invalid_name" >/dev/null 2>&1 || true
  docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT

pass() { printf 'ok   %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; failures=$((failures + 1)); }

docker build --file "$root/app/Dockerfile" --tag "$image" "$root/app"
issuer_origin="https://issuer.example.test"
plausible_api_host="https://stats.example.test"

start_container() {
  current_name=$1
  shift
  docker run -d --name "$current_name" -p 127.0.0.1::8080 \
    -e NGINX_ENTRYPOINT_QUIET_LOGS=1 -e OIDC_ISSUER_ORIGIN="$issuer_origin" "$@" "$image" >/dev/null
  port=$(docker port "$current_name" 8080/tcp | head -n 1 | sed 's/.*://')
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
    docker logs "$current_name" 2>&1 | tail -20
    echo "portal image did not serve the home page"
    exit 1
  fi
}

stop_container() {
  docker rm -f "$1" >/dev/null 2>&1 || true
}

start_container "$configured_name" -e "PLAUSIBLE_API_HOST=$plausible_api_host"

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
expected_csp=$(printf '%s' "$expected_csp" | sed "s|\${PLAUSIBLE_API_HOST}|$plausible_api_host|g")
actual_csp=$(value "$headers" Content-Security-Policy)
if [ -n "$expected_csp" ] && [ "$actual_csp" = "$expected_csp" ]; then
  pass "Content-Security-Policy matches app/nginx.conf"
else
  fail "Content-Security-Policy did not match app/nginx.conf"
fi
case "$actual_csp" in
  *"$plausible_api_host"*) pass "configured Plausible origin is present in the served policy" ;;
  *) fail "configured Plausible origin is missing from the served policy" ;;
esac

[ -z "$(value "$headers" Strict-Transport-Security)" ] \
  && pass "HSTS is omitted on direct HTTP" \
  || fail "HSTS must be omitted on direct HTTP"

expected_no_plausible=$(printf '%s' "$expected_csp" | sed "s|$plausible_api_host||g")
stop_container "$configured_name"

start_container "$default_name"
actual_csp=$(value "$headers" Content-Security-Policy)
[ "$actual_csp" = "$expected_no_plausible" ] \
  && pass "Content-Security-Policy omits Plausible when unset" \
  || fail "Content-Security-Policy must omit Plausible when unset"
stop_container "$default_name"

start_container "$invalid_name" -e 'PLAUSIBLE_API_HOST=https://stats.example.test; connect-src *'
actual_csp=$(value "$headers" Content-Security-Policy)
[ "$actual_csp" = "$expected_no_plausible" ] \
  && pass "Content-Security-Policy rejects an unsafe Plausible value" \
  || fail "Content-Security-Policy accepted an unsafe Plausible value"
stop_container "$invalid_name"

[ "$failures" -eq 0 ] && echo "all portal image header checks passed" || { echo "$failures portal image header check(s) failed"; exit 1; }
