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
  csp=$(value "$h" Content-Security-Policy)
  printf '%s' "$csp" | grep -q "form-action 'self' https://portal.biel.dev.br;" && pass "CSP lets the sign-in form go to the main Virki (default issuer)" || fail "form-action does not allow the issuer: $csp"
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

echo "== a configured issuer, and an invalid one"
if start -e OIDC_ISSUER_ORIGIN=https://portal.example.test; then
  csp=$(value "$(headers "http://127.0.0.1:$port/")" Content-Security-Policy)
  printf '%s' "$csp" | grep -q "form-action 'self' https://portal.example.test;" && pass "form-action follows OIDC_ISSUER_ORIGIN" || fail "issuer not in form-action: $csp"
  csp=$(value "$(headers "http://127.0.0.1:$port/adblock-test")" Content-Security-Policy)
  printf '%s' "$csp" | grep -q "form-action 'self' https://portal.example.test;" && pass "the isolation-free route has the same form-action" || fail "adblock route CSP differs: $csp"
else
  fail "issuer container did not start"
fi
if start -e 'OIDC_ISSUER_ORIGIN=https://evil.example.test; script-src *'; then
  csp=$(value "$(headers "http://127.0.0.1:$port/")" Content-Security-Policy)
  printf '%s' "$csp" | grep -q "evil.example" && fail "an invalid issuer reached the CSP: $csp" || pass "an invalid issuer value is ignored (default used)"
else
  fail "invalid-issuer container did not start"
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


echo "== sign-in gate (stub auth service and stub API on a private network)"
net=virki-nginx-net-$$
docker network create "$net" >/dev/null 2>&1
stub() { # alias port script
  docker run -d --name "virki-stub-$1-$$" --network "$net" --network-alias "$1" node:22-alpine node -e "$3" >/dev/null
}
AUTH_JS="require('http').createServer((q,r)=>{if(q.url==='/auth/verify'){if((q.headers.cookie||'').includes('ok=1')){r.writeHead(204,{'X-Virki-Subject':'stub-user'});return r.end()}r.writeHead(401);return r.end()}r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({path:q.url,proto:q.headers['x-virki-proto'],ip:q.headers['x-real-ip'],host:q.headers.host}))}).listen(3100)"
API_JS="require('http').createServer((q,r)=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({reached:true,path:q.url,subject:q.headers['x-virki-subject']||''}))}).listen(3000)"
stub virki-auth 3100 "$AUTH_JS"
stub virki-api 3000 "$API_JS"
sleep 2
if start --network "$net" -e TRUSTED_PROXY_CIDR=0.0.0.0/0,::/0; then
  body=$(curl -s --max-time 10 "http://127.0.0.1:$port/api/v1/stats/top?limit=7")
  printf '%s' "$body" | grep -Fq '"path":"/api/v1/stats/top?limit=7"' && pass "root stats route reaches the API" || fail "root stats route was not proxied correctly: $body"
  docker logs "$name" 2>&1 | grep -Fq 'GET /api/v1/stats/top?limit=7 HTTP/1.1' && fail "root stats request reached the access log" || pass "root stats request is omitted from the access log"
  curl -s --max-time 10 "http://127.0.0.1:$port/api/v1/log-probe?source=root" >/dev/null
  docker logs "$name" 2>&1 | grep -Fq 'GET /api/v1/log-probe?source=root HTTP/1.1' && pass "ordinary root API request remains in the access log" || fail "ordinary root API request was not logged"
  body=$(curl -s --max-time 10 "http://127.0.0.1:$port/api/v1/private/ebooks/convert")
  printf '%s' "$body" | grep -q '"LOGIN_REQUIRED"' && pass "private API route without a session: LOGIN_REQUIRED" || fail "private route did not ask for login: $body"
  printf '%s' "$body" | grep -q reached && fail "the API was reached without a session" || pass "the API is not reached without a session"
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/api/v1/private/ebooks/convert")
  [ "$code" = 401 ] && pass "401 status for an anonymous caller" || fail "expected 401, got $code"
  body=$(curl -s --max-time 10 -H 'Cookie: ok=1' "http://127.0.0.1:$port/api/v1/private/ebooks/convert")
  printf '%s' "$body" | grep -q '"subject":"stub-user"' && pass "a signed-in caller reaches the API with the verified subject" || fail "signed-in call failed: $body"
  body=$(curl -s --max-time 10 -H 'Cookie: ok=1' -H 'X-Virki-Subject: forged' "http://127.0.0.1:$port/api/v1/ping")
  printf '%s' "$body" | grep -q '"subject":""' && pass "a forged X-Virki-Subject never reaches the API on public routes" || fail "forged subject reached the API: $body"
  body=$(curl -s --max-time 10 -H 'X-Forwarded-Proto: https' -H 'X-Virki-Proto: https' -H 'X-Forwarded-For: 203.0.113.50' "http://127.0.0.1:$port/auth/session")
  printf '%s' "$body" | grep -q '"proto":"https"' && pass "/auth/* is proxied and told HTTPS by the trusted proxy path" || fail "auth proxy answer: $body"
  printf '%s' "$body" | grep -q '"ip":"203.0.113.50"' && pass "the auth service gets the real client address" || fail "auth did not get the real IP: $body"
  body=$(curl -s --max-time 10 -H 'X-Virki-Proto: https' "http://127.0.0.1:$port/auth/session")
  printf '%s' "$body" | grep -q '"proto":"http"' && pass "a browser cannot claim HTTPS through X-Virki-Proto" || fail "forged X-Virki-Proto accepted: $body"
  for p in /auth/verify /auth/health; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port$p")
    [ "$code" = 404 ] && pass "$p is not public" || fail "$p answered $code"
  done
  echo "== sign-in routes under BASE_URL=/util/"
  if start --network "$net" -e BASE_URL=/util/ -e TRUSTED_PROXY_CIDR=0.0.0.0/0,::/0; then
    body=$(curl -s --max-time 10 "http://127.0.0.1:$port/util/api/v1/stats/top?limit=8")
    printf '%s' "$body" | grep -Fq '"path":"/api/v1/stats/top?limit=8"' && pass "prefixed stats route reaches the API without its deployment prefix" || fail "prefixed stats route was not proxied correctly: $body"
    docker logs "$name" 2>&1 | grep -Fq 'GET /util/api/v1/stats/top?limit=8 HTTP/1.1' && fail "prefixed stats request reached the access log" || pass "prefixed stats request is omitted from the access log"
    curl -s --max-time 10 "http://127.0.0.1:$port/util/api/v1/log-probe?source=base" >/dev/null
    docker logs "$name" 2>&1 | grep -Fq 'GET /util/api/v1/log-probe?source=base HTTP/1.1' && pass "ordinary prefixed API request remains in the access log" || fail "ordinary prefixed API request was not logged"
    body=$(curl -s --max-time 10 "http://127.0.0.1:$port/util/auth/session")
    printf '%s' "$body" | grep -q '"path":"/auth/session"' && pass "prefixed auth routes reach the auth service without the deployment prefix" || fail "prefixed auth route fell through or kept its prefix: $body"
    for p in /util/auth/verify /util/auth/health; do
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port$p")
      [ "$code" = 404 ] && pass "$p is not public" || fail "$p answered $code"
    done
    body=$(curl -s --max-time 10 -H 'Cookie: ok=1' "http://127.0.0.1:$port/util/api/v1/private/ebooks/convert")
    printf '%s' "$body" | grep -q '"subject":"stub-user"' && pass "private API auth still works below BASE_URL" || fail "prefixed private route failed: $body"
    docker rm -f "virki-stub-virki-api-$$" >/dev/null 2>&1
    sleep 1
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/util/api/v1/stats/error-probe?source=base")
    [ "$code" = 503 ] && pass "prefixed stats proxy failure stays generic (503)" || fail "prefixed stats proxy failure answered $code"
    docker logs "$name" 2>&1 | grep -Fq 'request: "GET /util/api/v1/stats/error-probe?source=base HTTP/1.1"' && fail "prefixed stats proxy failure reached the Nginx error log" || pass "prefixed stats proxy failure is omitted from the Nginx error log"
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/util/api/v1/log-probe?source=base-down")
    [ "$code" = 503 ] && pass "ordinary prefixed API failure stays generic (503)" || fail "ordinary API proxy failure answered $code"
    docker logs "$name" 2>&1 | grep -Fq 'request: "GET /util/api/v1/log-probe?source=base-down HTTP/1.1"' && pass "ordinary prefixed API proxy failure remains in the Nginx error log" || fail "ordinary API proxy failure was not logged"
    echo "== root stats proxy error logging"
    if start --network "$net" -e TRUSTED_PROXY_CIDR=0.0.0.0/0,::/0; then
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/api/v1/stats/error-probe?source=root-failure")
      [ "$code" = 503 ] && pass "root stats proxy failure stays generic (503)" || fail "root stats proxy failure answered $code"
      docker logs "$name" 2>&1 | grep -Fq 'request: "GET /api/v1/stats/error-probe?source=root-failure HTTP/1.1"' && fail "root stats proxy failure reached the Nginx error log" || pass "root stats proxy failure is omitted from the Nginx error log"
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "http://127.0.0.1:$port/api/v1/log-probe?source=root-down")
      [ "$code" = 503 ] && pass "ordinary root API failure stays generic (503)" || fail "ordinary root API proxy failure answered $code"
      docker logs "$name" 2>&1 | grep -Fq 'request: "GET /api/v1/log-probe?source=root-down HTTP/1.1"' && pass "ordinary root API proxy failure remains in the Nginx error log" || fail "ordinary root API proxy failure was not logged"
    else
      fail "root error-log container did not start"
    fi
  else
    fail "subpath gate container did not start"
  fi
  docker rm -f "virki-stub-virki-auth-$$" >/dev/null 2>&1
  sleep 1
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H 'Cookie: ok=1' "http://127.0.0.1:$port/api/v1/private/ebooks/convert")
  [ "$code" = 503 ] && pass "private routes fail closed (503) when the auth service is down" || fail "private route with the auth service down answered $code"
  body=$(curl -s --max-time 15 "http://127.0.0.1:$port/auth/session")
  printf '%s' "$body" | grep -q '"AUTH_UNAVAILABLE"' && pass "/auth/* says AUTH_UNAVAILABLE when the service is down" || fail "auth-down answer: $body"
else
  fail "gate container did not start"
fi
docker rm -f "virki-stub-virki-auth-$$" "virki-stub-virki-api-$$" >/dev/null 2>&1
docker network rm "$net" >/dev/null 2>&1
docker rm -f "$name" >/dev/null 2>&1
[ $failures -eq 0 ] && echo "all nginx config checks passed" || { echo "$failures nginx config check(s) failed"; exit 1; }
