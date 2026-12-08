# Local replacement for `browserify-sign`

`vite-plugin-node-polyfills` gives the browser bundle a `crypto` module whose `createSign` and `createVerify` come from
`browserify-sign`, and sshpk uses them in the signing and key tools. Every release of it signs ECDSA with a curve
library that has an open security advisory and no patched version.

This is `browserify-sign` 4.2.6 (ISC, see `LICENSE`) with only the ECDSA branch moved to `@noble/curves`
(`browser/ec.js`). RSA and DSA are upstream's code. The P-192 and P-224 curves are no longer supported; no tool in the
app can produce or read them. `pnpm-workspace.yaml` overrides the registry package with this folder, and
`src/utils/node-crypto-polyfill.test.ts` holds its outputs to the ones recorded from upstream.
