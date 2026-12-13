#!/bin/sh
# Starts the portal nginx config (app/nginx.conf + docker-entrypoint.d, rendered exactly as the image does)
# in a throwaway container and checks the security headers, HSTS and real-client-address handling.
# No build needed, only the stock nginx-unprivileged image. Usage: sh scripts/test-nginx-config.sh
# NGINX_TEMPLATE can point at another template file (used to watch the test fail against an old config).
set -u
export MSYS_NO_PATHCONV=1
root=$(cd "$(dirname "$0")/.." && pwd)
template=${NGINX_TEMPLATE:-$root/app/nginx.conf}
image=${NGINX_IMAGE:-nginx/nginx-unprivileged:alpine}
failures=0
name=virki-nginx-test-$$

pass() { printf 'ok   %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1"; failures=$((failures + 1)); }

start() { # extra docker args...
  docker rm -f "$name" >/dev/null 2>&1
  docker run -d --name "$name" -p 127.0.0.1::8080 \
    -e PORT=8080 -e NGINX_ENTRYPOINT_QUIET_LOGS=1 "$@" \
    -v "$template:/etc/nginx/templates/default.conf.template:ro" \
    -v "$root/app/docker-entrypoint.d/17-resolve-trusted-proxy.envsh:/docker-entrypoint.d/17-resolve-trusted-proxy.envsh:ro" \
    -v "$root/app/docker-entrypoint.d/18-resolve-base-url.envsh:/docker-entrypoint.d/18-resolve-base-url.envsh:ro" \
    -v "$root/apps:/etc/nginx/apps:ro" \
    "$image" >/dev/null || return 1
  port=$(docker port "$name" 8080/tcp | head -n 1 | sed 's/.*://')
  i=0
  while [ $i -lt 40 ]; do
    curl -s --max-time 5 "http://127.0.0.1:$port/" >/dev/null && return 0
    i=$((i + 1)); sleep 0.5
  done
  docker logs "$name" 2>&1 | tail -20
  return 1
}

# HEAD request: same headers, no body to discard (a shell redirect is safe where `-o /dev/null` is not, on Windows curl).
headers() { curl -s --max-time 10 -I "$@"; }
has() { printf '%s\n' "$1" | grep -qi "^$2:" ; }
value() { printf '%s\n' "$1" | grep -i "^$2:" | head -n 1 | tr -d '\r' | sed 's/^[^:]*: *//'; }

check_header() { # label headers name expected
  got=$(value "$2" "$3")
  [ "$got" = "$4" ] && pass "$1: $3 = $4" || fail "$1: $3 expected '$4', got '$got'"
}

echo "== entrypoint scripts"
# The official nginx entrypoint silently ignores an .envsh/.sh file without the executable bit, and a Windows
# checkout cannot show that, so check the mode git records.
if command -v git >/dev/null 2>&1 && git -C "$root" rev-parse --git-dir >/dev/null 2>&1; then
  notexec=$(git -C "$root" ls-files --stage app/docker-entrypoint.d | grep -v '^100755' || true)
  [ -z "$notexec" ] && pass "all docker-entrypoint.d scripts are executable in git" || fail "not executable in git: $notexec"
fi

echo "== default: trusts nobody"
if start; then
  h=$(headers "http://127.0.0.1:$port/")
  check_header "/" "$h" X-Content-Type-Options nosniff
  check_header "/" "$h" X-Frame-Options SAMEORIGIN
  check_header "/" "$h" Referrer-Policy strict-origin-when-cross-origin
  check_header "/" "$h" X-Permitted-Cross-Domain-Policies none
  check_header "/" "$h" Cross-Origin-Resource-Policy same-site
  check_header "/" "$h" Cross-Origin-Opener-Policy same-origin
  check_header "/" "$h" Cross-Origin-Embedder-Policy require-corp
  has "$h" Content-Security-Policy && pass "/: CSP present" || fail "/: CSP missing"
  h=$(headers -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/")
  has "$h" Strict-Transport-Security && fail "untrusted peer must not get HSTS" || pass "no HSTS when no proxy is trusted"
  curl -s --max-time 10 -H 'X-Forwarded-For: 203.0.113.9' "http://127.0.0.1:$port/" >/dev/null
  docker logs "$name" 2>&1 | grep -q '^203\.0\.113\.9 ' && fail "spoofed X-Forwarded-For reached the log" || pass "X-Forwarded-For ignored without a trusted proxy"
  h=$(headers "http://127.0.0.1:$port/adblock-test")
  check_header "adblock route" "$h" X-Content-Type-Options nosniff
  check_header "adblock route" "$h" Cross-Origin-Resource-Policy same-site
  has "$h" Cross-Origin-Embedder-Policy && fail "adblock route must stay without COEP" || pass "adblock route has no COEP"
  h=$(headers "http://127.0.0.1:$port/cyberchef/x")
  has "$h" X-Virki-Sub-App && pass "sub-app proxy still routed" || fail "sub-app proxy marker missing"
else
  fail "default container did not start"
fi

echo "== trusted proxy 0.0.0.0/0,::/0"
if start -e TRUSTED_PROXY_CIDR=0.0.0.0/0,::/0 -e HSTS_MAX_AGE=600; then
  h=$(headers -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/")
  check_header "https via proxy" "$h" Strict-Transport-Security max-age=600
  h=$(headers -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/adblock-test")
  check_header "https via proxy, adblock route" "$h" Strict-Transport-Security max-age=600
  h=$(headers -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/cyberchef/x")
  check_header "https via proxy, sub-app" "$h" Strict-Transport-Security max-age=600
  h=$(headers -H 'X-Forwarded-Proto: http' "http://127.0.0.1:$port/")
  has "$h" Strict-Transport-Security && fail "HSTS on a plain HTTP request" || pass "no HSTS when the proxy says http"
  h=$(headers "http://127.0.0.1:$port/")
  has "$h" Strict-Transport-Security && fail "HSTS without X-Forwarded-Proto" || pass "no HSTS without X-Forwarded-Proto"
  curl -s --max-time 10 -H 'X-Forwarded-For: 203.0.113.9' "http://127.0.0.1:$port/" >/dev/null
  docker logs "$name" 2>&1 | grep -q '^203\.0\.113\.9 ' && pass "real client address taken from X-Forwarded-For" || fail "real client address not used"
else
  fail "trusted-proxy container did not start"
fi

echo "== a proxy range that does not contain the caller"
if start -e TRUSTED_PROXY_CIDR=192.0.2.0/24; then
  h=$(headers -H 'X-Forwarded-Proto: https' "http://127.0.0.1:$port/")
  has "$h" Strict-Transport-Security && fail "HSTS from a peer outside the trusted range" || pass "no HSTS from an untrusted peer"
else
  fail "narrow-range container did not start"
fi

echo "== invalid settings fall back safely"
if start -e 'TRUSTED_PROXY_CIDR=1.2.3.4;evil' -e TRUSTED_PROXY_HEADER='X Bad'; then
  pass "container starts with invalid proxy settings"
else
  fail "invalid proxy settings broke nginx"
fi

docker rm -f "$name" >/dev/null 2>&1
[ $failures -eq 0 ] && echo "all nginx config checks passed" || { echo "$failures nginx config check(s) failed"; exit 1; }
