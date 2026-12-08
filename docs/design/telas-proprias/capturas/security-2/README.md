# Security round 2: browser check (PR #40)

Browser check of the signing, PGP and key-generation tools on `bielxdh3/vk-security-2`.

- One headless Chromium 158 (Alpine package), driven by Playwright 1.62 from inside a `node:24-alpine` dev container.
- Vite 8.4.1 dev server with `--host 0.0.0.0 --port 5173`. Every page was opened at `http://<container IP>:5173`: plain HTTP, not localhost, so the origin is not a secure context. `pgp-results.json` and `ecdsa-keygen-results.json` record `insecureContext: true`.
- Desktop is 1280 × 800; mobile is 375 × 812 with touch.

## Results

| Step | Page | Result |
|---|---|---|
| 2. RSA-2048 and ECDSA P-256: sign, verify, tampered, wrong key, wrong text | `/rsa-ecdsa-signing` | Pass, desktop and mobile |
| 2. ECDSA key with SHA-1 selected | `/rsa-ecdsa-signing` | Refused with a message, desktop and mobile |
| 3. PGP keygen, encrypt, decrypt, sign, verify over plain HTTP | `/pgp-key-pair-generator`, `/pgp-encryption` | Pass: seven curves on desktop, p256 on mobile |
| 4. Smoke run of a tool built on `sshpk` | `/ecdsa-key-pair-generator` | Pass, desktop and mobile |

Typecheck passes. Lint: `oxlint src` reports 0 errors and 55 warnings, none in the changed tool. Unit tests for the changed tool and the polyfill: 38 passed.

## Setup

- Container `vk-dev-vk-security-2`: the worktree's `app/` is bind-mounted at `/app`, and `node_modules` is a tmpfs filled by `pnpm install --frozen-lockfile` with pnpm 12.6.0, the version CI uses.
- The shared `vk-nm` volume was not used. Its `node_modules/.pnpm/lock.yaml` differs from `app/pnpm-lock.yaml`, and `@unhead/vue` is missing, so Vite fails to resolve `@unhead/vue/client`. Nothing was installed into it.
- Private key fields are masked in every capture (signing, PGP sign and decrypt, both key generators), and so are the PGP encrypt and decrypt passphrase fields. The PGP keygen passphrase is a password field and shows as dots.

## Step 2: signing and verification

Each run generated its keys with Node's `crypto`, because the page takes pasted keys. Node's OpenSSL then checked the default-hash signature and the tampered one, independently of the page.

- Sign with the default hash (SHA-256): OpenSSL accepts the signature, in all four runs.
- Right signature: "Signature verified / Signature is valid for the given text".
- Tampered signature (last byte flipped): "Signature failed / Signature is NOT valid for the given text". OpenSSL rejects it too.
- Right signature with another public key of the same type: "Signature failed".
- Right key and signature with other text: "Signature failed".
- ECDSA key with SHA-1 selected: "Error while signing / ECDSA keys cannot be signed with SHA-1 or MD5: choose SHA-256, SHA-384 or SHA-512." No signature is produced.

## Step 3: PGP over plain HTTP

For each curve, the keygen page creates a key pair with a passphrase. The encryption page encrypts and signs with that key, then decrypts and verifies against the sender's public key. In all eight runs the decrypted text equals the input and no signature error shows.

Then the sender key is replaced by a second key from the keygen page's Refresh button. The text still decrypts, and the page shows "Signature verification / Signature could not be verified: … Could not find signing key with key ID …".

Node parsed each generated public key with the app's `openpgp` (6.3.1) and reported the curve the page had chosen: nistP256 (p256), nistP384, nistP521, brainpoolP256r1, brainpoolP384r1, brainpoolP512r1 and secp256k1.

## Step 4: smoke run on the polyfill path

`/ecdsa-key-pair-generator` is built on `sshpk`, which runs on the browser `crypto` polyfill. It produced an `ecdsa-sha2-nistp256` public key and an OpenSSH private key on both viewports, with no page or console errors (the script filters out the COOP notice described below).

## Bug found and fixed (test first)

**ECDSA keys could not be signed with the default hash.** The signing card defaults to SHA-1. With an ECDSA key, the page showed "Error while signing" with "wrong private key type" and no signature. Selecting SHA-256 by hand takes the code path the fix leaves unchanged, and the ECDSA runs above sign with it.

Cause: this PR adds the `browserify-sign` stub in `app/stubs/` and points `pnpm-workspace.yaml` at it. The stub keeps upstream 4.2.6's `sign.js` checks, and its README says only the ECDSA math moved to `@noble/curves`. The EC branch accepts only the `ecdsa` and `ecdsa/rsa` sign types, so a SHA-1 request throws "wrong private key type" (upstream line 18). The bug predates this PR: main defaults to SHA-1 too (`ref('sha1')`) and locks the same upstream version. I confirmed that by reading the upstream source, not by running main.

Fix in `rsa-ecdsa-signing.vue`:
- the default hash is SHA-256 for both key types;
- an ECDSA key with SHA-1 or MD5 gets an error that names the supported hashes.

Test first: three tests added to `rsa-ecdsa-signing.test.ts` fail on the old component. Red run: `Tests 3 failed | 9 passed (12)`. Green after the fix: `rsa-ecdsa-signing.test.ts` and `node-crypto-polyfill.test.ts` pass, 38 tests in total. Those tests run in vitest, where sshpk signs with Node's crypto, so they check the default and the message, not the polyfill error. The browser runs above reproduce the polyfill error.

**Behaviour change to review:** RSA signing also defaults to SHA-256 now (it was SHA-1), so signatures made with the default change. Verification is unchanged: it still tries every hash the page offers.

## Observed, not changed

- **Dev server reloads (k6).** `app/src/tools/k6-script-generator/k6-script-generator.vue` builds a k6 script in a template literal (lines 185–194) that begins with `import http from 'k6/http'` and `import { sleep, check } from 'k6'`. Vite's log lists `k6` and `k6/http` among the imports it could not resolve, then re-optimizes dependencies, which reloads open pages. Early runs failed on `page.goto` timeouts and on assertions that lost their page. Seen on the dev server only.
- **onnxruntime-web.** `app/vite.config.ts` lists `onnxruntime-web` in `optimizeDeps.include` (line 367), but it is not in `app/package.json`. Vite logs `Failed to resolve dependency: onnxruntime-web`.
- **Passphrases shown as typed.** The signing card's passphrase and the PGP encrypt and decrypt passphrases are `c-input-text` without `type="password"`, so they show in plain text. The PGP keygen passphrase is a password field. Making the other three password fields would match it.
- **COOP notice.** `app/vite.config.ts` sends COOP and COEP headers. Browsers ignore them on a non-secure origin and log "The Cross-Origin-Opener-Policy header has been ignored…". Expected on plain HTTP.
- **OpenPGP fallback logs.** On plain HTTP, OpenPGP.js logs each WebCrypto fallback as `console.error` ("[OpenPGP.js debug] Browser did not support … This WebCrypto operation needs a secure context (HTTPS)"). Those fallbacks are what the WebCrypto stand-in is there to trigger, so they are not failures. No PGP or signing run had a page error or an HTTP error response.
- **Formatting.** `oxfmt --check` flags `rsa-ecdsa-signing.test.ts`. It already did at HEAD, and `app/package.json` has no format script, so the file was left as it was. Some flagged lines are in the helper this PR adds (arrow parentheses, one quoted key).

## Checks run in the container

- Typecheck: `vue-tsc --noEmit -p tsconfig.vitest.json --composite false`, exit 0.
- Lint: `oxlint src` (the `lint` script): 0 errors, 55 warnings. `oxlint src/tools/rsa-ecdsa-signing`: 0 warnings, 0 errors.
- Unit tests: `rsa-ecdsa-signing.test.ts` and `node-crypto-polyfill.test.ts`: 38 passed. The full suite runs in CI.

## Files

- `signing-rsa-<state>-<viewport>.png` (states `1-empty`, `2-signed`, `3-verified`, `4-tampered-failed`, `5-wrong-key-failed`, `6-wrong-text-failed`) and `signing-ecdsa-<state>-<viewport>.png` (the same states plus `7-sha1-refused`).
- `pgp-<curve>-1-keygen-<viewport>.png` and `pgp-<curve>-2-roundtrip-<viewport>.png`: every curve on desktop, p256 on mobile. `pgp-<curve>-3-wrong-sender-<viewport>.png`: p256 and brainpoolP256r1 on desktop, p256 on mobile.
- `ecdsa-keygen-<viewport>.png`.
- `signing-results.json`, `pgp-results.json`, `ecdsa-keygen-results.json`: raw results of each run.
