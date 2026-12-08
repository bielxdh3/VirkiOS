// Plain HTTP on anything but localhost: the browser has `crypto.getRandomValues` but no `crypto.subtle`.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const nodeProcess: typeof process = Reflect.get(globalThis, 'process');
const { createHash, webcrypto } = nodeProcess.getBuiltinModule('node:crypto');

// The curves the PGP key generator offers outside a secure context.
const CURVES = ['p256', 'p384', 'p521', 'brainpoolP256r1', 'brainpoolP384r1', 'brainpoolP512r1', 'secp256k1'];

let openpgp: typeof import('openpgp');

beforeAll(async () => {
  vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
  await import('./insecure-context-webcrypto');
  // The browser build: the one Vitest would resolve falls back to Node's own WebCrypto.
  const browserBuild = `${nodeProcess.cwd()}/node_modules/openpgp/dist/openpgp.mjs`;
  openpgp = await import(/* @vite-ignore */ browserBuild);
  openpgp.config.rejectCurves = new Set();
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('WebCrypto stand-in for insecure contexts', () => {
  it.each(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'])('digests %s like Node does', async (algorithm) => {
    // A view into a larger buffer, so the offset and length have to be honored.
    const data = new TextEncoder().encode('..VirkiOS..').subarray(2, 9);
    const digest = await crypto.subtle.digest(algorithm, data);
    const expected = createHash(algorithm.replace('-', '').toLowerCase()).update('VirkiOS').digest('hex');

    expect(Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')).toBe(expected);
  });

  it('answers NotSupportedError to everything else', async () => {
    await expect(crypto.subtle.generateKey('Ed25519', true, ['sign'])).rejects.toMatchObject({
      name: 'NotSupportedError',
    });
  });

  it.each(CURVES)('lets OpenPGP generate, encrypt and read back with %s', async (curve) => {
    const { privateKey, publicKey } = await openpgp.generateKey({
      type: 'ecc',
      curve: curve as import('openpgp').EllipticCurveName,
      userIDs: [{ name: 'Virki', email: 'virki@example.com' }],
      passphrase: 'secret',
      format: 'armored',
    });
    const publicKeyObject = await openpgp.readKey({ armoredKey: publicKey });
    const privateKeyObject = await openpgp.decryptKey({
      privateKey: await openpgp.readPrivateKey({ armoredKey: privateKey }),
      passphrase: 'secret',
    });

    const encrypted = await openpgp.encrypt({
      message: await openpgp.createMessage({ text: 'hello' }),
      encryptionKeys: publicKeyObject,
      signingKeys: privateKeyObject,
    });
    const { data, signatures } = await openpgp.decrypt({
      message: await openpgp.readMessage({ armoredMessage: encrypted as string }),
      decryptionKeys: privateKeyObject,
      verificationKeys: publicKeyObject,
    });

    expect(data).toBe('hello');
    await expect(signatures[0].verified).resolves.toBe(true);
  });
});
