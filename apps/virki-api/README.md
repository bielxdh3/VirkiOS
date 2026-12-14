# Virki API

The portal-only API for server-side network tools. The service has no published host port; the portal proxies `/api/` to it over the Compose network.

## Runtime settings

| Variable | Default | Bounds |
| --- | ---: | ---: |
| `PORT` | `3000` | 1–65535 |
| `RATE_LIMIT_MAX` | `120` | 1–10000 requests per caller per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | 1000–3600000 milliseconds |
| `REQUEST_TIMEOUT_MS` | `8000` | 1000–15000 milliseconds |
| `MAX_DOWNLOAD_BYTES` | `20971520` | 1024–52428800 bytes per request |
| `TRUSTED_PROXY` | unset (off) | `1`, `true` or `yes` makes the API believe `X-Real-IP` as the caller address; off, it uses the socket address |

Network requests accept only HTTP or HTTPS destinations that resolve exclusively to public addresses. Redirect destinations are resolved and checked again before each request. TCP port scans and TLS certificate checks are limited to 21, 22, 25, 53, 80, 110, 143, 443, 465, 587, 993, 995, 8080, and 8443. Downloads are streamed, limited to 10 links, 5 MiB per file, and 20 MiB total by default.

At most 8 network-tool operations run at once. Additional requests receive HTTP 503 (`CONCURRENCY_LIMITED`) and a warning log entry.

Every tool request writes one JSON line to stdout (`ts`, `level`, `event`, `method`, `path`, `status`, `duration_ms`, `client`). `rate_limited`, `concurrency_limited` and `blocked` (a private or reserved target) are logged as warnings and server-side failures as errors. Request bodies, query strings and error messages are never logged, and `/api/health` is not logged.

The image runs as the unprivileged `node` user. `NET_RAW` is the only added Linux capability, for ICMP ping.

## Local tests

Run `npm test` from this directory with Node.js 24 or newer.
