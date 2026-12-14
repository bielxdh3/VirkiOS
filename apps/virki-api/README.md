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
| `STATS_DATABASE_URL_FILE` | unset (stats disabled) | Path to the PostgreSQL URL secret file; Compose mounts it at `/run/secrets/virki_stats_database_url` |

## Anonymous tool-open counter

- `POST /api/v1/stats/tool-open` accepts `{ "toolId": "/json-prettify" }` for a registered tool path and returns HTTP 204. The API stores only the tool path, UTC date, and aggregate count in the separate `virki_stats` database.
- `GET /api/v1/stats/top` returns `{ "tools": [{ "toolId": "/json-prettify", "count": 42 }] }`, ranked over the last 30 UTC dates. `limit` defaults to 8 and accepts values from 1 through 20; the top 20 are cached for five minutes.
- `DNT: 1` and `Sec-GPC: 1` make the POST return 204 without recording a count. POST uses the existing per-IP rate limit. The API's own logs omit client-identifying fields for stats routes, and the database stores no IP address, user agent, cookie, or other visitor identifier. The portal's general Nginx access log still handles proxied `/api/` requests and can include the client address and user agent; this API change does not redact that ingress log.
- If the stats database is not configured or is unavailable, POST still returns 204 without recording a count and GET returns a generic HTTP 503 response. Other API services and health checks remain available.
- In Compose, `VIRKI_STATS_DATABASE_URL_FILE` selects the host-side secret file; inside the API container the corresponding path is `STATS_DATABASE_URL_FILE`. See [operational setup](../../docs/operacao.md#11-contador-anônimo-de-ferramentas).

Network requests accept only HTTP or HTTPS destinations that resolve exclusively to public addresses. Redirect destinations are resolved and checked again before each request. TCP port scans and TLS certificate checks are limited to 21, 22, 25, 53, 80, 110, 143, 443, 465, 587, 993, 995, 8080, and 8443. Downloads are streamed, limited to 10 links, 5 MiB per file, and 20 MiB total by default.

At most 8 network-tool operations run at once. Additional requests receive HTTP 503 (`CONCURRENCY_LIMITED`) and a warning log entry.

Every non-stats tool request writes one JSON line to stdout (`ts`, `level`, `event`, `method`, `path`, `status`, `duration_ms`, `client`). `rate_limited`, `concurrency_limited` and `blocked` (a private or reserved target) are logged as warnings and server-side failures as errors. Stats routes deliberately omit request and client-identifying logs. Request bodies, query strings and error messages are never logged, and `/api/health` is not logged.

The image runs as the unprivileged `node` user. `NET_RAW` is the only added Linux capability, for ICMP ping.

## Local tests

Run `npm ci --ignore-scripts && npm test` from this directory with Node.js 24 or newer.
