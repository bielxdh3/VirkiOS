# virki-auth: origin of the code

Sign-in service of Virki OS: a confidential OIDC client of the main Virki (identity provider, `https://portal.biel.dev.br`).
Access is whatever the ADMIN grants under Hub > Acessos; there is no local user system.

Copied from the owner's repository https://github.com/bielxdh3/Virki at commit `df87e58df5e6461899beb64381c8df4b737aceed` (the owner's own code; the repository has no license file):

| Here | There |
|---|---|
| `sdk/src/*.ts` | `packages/oidc-node/src/` (the `@virki/oidc-node` SDK, unchanged; the PostgreSQL integration test was left out) |
| `src/security.mjs`, `src/server.mjs` | `examples/oidc-node-rp/security.mjs`, `server.mjs` |
| `schema.sql` | `examples/oidc-node-rp/schema.psql.txt` |
| `test/server.test.mjs`, `test/security.test.mjs` | `examples/oidc-node-rp/server.test.mjs`, `security.test.mjs` |

Documented in the Virki repository: `docs/sso-integration.md`, `docs/sso-node-sdk.md`.

## What was changed on purpose

- Routes live under `/auth` (`/auth/login`, `/auth/callback`, `/auth/logout`); there is no HTML page. `/auth/session` answers JSON for the SPA, `/auth/verify` answers nginx `auth_request`, `/auth/health` the container healthcheck (the last two are never public).
- The service speaks plain HTTP on an internal network. "Was it HTTPS" comes from `X-Virki-Proto`, set by nginx from its trusted-proxy check; the caller address from `X-Real-IP`.
- After sign-in the browser returns to the page that asked for it (a same-origin path in a short-lived cookie); a refusal by the issuer returns with `?login=denied` or `?login=failed`.
- Configuration from the environment or `*_FILE` secrets (`src/config.mjs`); the schema is applied on start; expired rows are removed every 10 minutes (`src/cleanup.mjs`, the SDK's three DELETEs).
- The SDK targets Node 22; the image uses `node:22-alpine`.
