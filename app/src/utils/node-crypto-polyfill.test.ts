// What `crypto.createSign`, `createVerify` and `createECDH` do in the browser bundle (sshpk, behind the signing and key
// tools). Vitest runs in Node, where `crypto` is native, so this loads the browser builds the polyfill chain resolves to.
import { describe, expect, it } from 'vitest';

// `nodePolyfills` also rewrites `node:*` imports, `process` and `Buffer` under Vitest, so Node's real modules are
// reached through a name the rewrite cannot see.
const nodeProcess: typeof process = Reflect.get(globalThis, 'process');
const { Buffer } = nodeProcess.getBuiltinModule('node:buffer');
const { createRequire } = nodeProcess.getBuiltinModule('node:module');
const { createECDH, createHash, createPrivateKey, createPublicKey, createSign, createVerify, generateKeyPairSync } =
  nodeProcess.getBuiltinModule('node:crypto');

const resolveFrom = (base: string, id: string) => createRequire(base).resolve(id);
const polyfills = createRequire(import.meta.url).resolve('vite-plugin-node-polyfills');
const stdlib = resolveFrom(polyfills, 'node-stdlib-browser');
const fromCryptoBrowserify = createRequire(resolveFrom(stdlib, 'crypto-browserify'));
const browserSign = fromCryptoBrowserify('browserify-sign/browser');
const browserECDH = fromCryptoBrowserify('create-ecdh/browser');

const CURVES = [
  { name: 'prime256v1', jwk: 'P-256', size: 32 },
  { name: 'secp384r1', jwk: 'P-384', size: 48 },
  { name: 'secp521r1', jwk: 'P-521', size: 66 },
];
// The names sshpk ends up asking for. SHA-1 and MD5 are RSA-only there.
const HASHES = ['sha256', 'sha384', 'sha512'];
const MESSAGE = 'VirkiOS signs this fixed message.';

// A key pair derived from a fixed scalar, so no private key is committed.
function fixedKeyPair({ name, jwk, size }: (typeof CURVES)[number]) {
  const d = Buffer.concat([createHash('sha512').update(name).digest(), createHash('sha512').update(jwk).digest()]);
  const scalar = d.subarray(0, size);
  if (size === 66) {
    scalar[0] = 0;
  }
  const ecdh = createECDH(name);
  ecdh.setPrivateKey(scalar);
  const point = ecdh.getPublicKey();
  const privateKey = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: jwk,
      d: scalar.toString('base64url'),
      x: point.subarray(1, 1 + size).toString('base64url'),
      y: point.subarray(1 + size).toString('base64url'),
    },
  });
  return {
    privatePem: privateKey.export({ type: 'sec1', format: 'pem' }) as string,
    publicPem: createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }) as string,
  };
}

// SHA-256 of each DER signature, recorded from the elliptic-based browserify-sign 4.2.6.
const RECORDED: Record<string, string> = {
  'prime256v1/sha256': '9151b9ddd6065397e201cc05158a2c2a036c2dde8aa4d6ebc7dfc6fbfd6e682d',
  'prime256v1/sha384': '5f052f8a7d8b140cae0225dacc4a44cbe4d8a22e2b53e69f6ebdccdd153202a4',
  'prime256v1/sha512': '724b48181f31f6116de878916ed113e334860ed2d74579bc847bfd09475a3eec',
  'secp384r1/sha256': 'f595108dbfa3b9dc5e05d2a3039d70df371ec13d827cf246029a0355c51b4613',
  'secp384r1/sha384': 'c7159c2a753d598f73973c5b285ab7f15943c76822a2c1b529531e3b6e62569a',
  'secp384r1/sha512': 'cf500b6f22e790cf4beaaeb0eaab52830205c1faf6cb19c9b8493edf9d238727',
  'secp521r1/sha256': '7986f67cc9d1557d5d736bf8911be1810f3aa41a524b2d3ddb2d62d21dbfbbcd',
  'secp521r1/sha384': 'd2d849cc50dc02b2b921cf595c8e85c692a00f1c4114e4ca9fcfded8ba12f4ee',
  'secp521r1/sha512': 'fe6327c257b53510ca7dd9ce003dd19a45ebd00505921246d3a9593d4dd54f4e',
};

describe('browser ECDSA (crypto.createSign / createVerify)', () => {
  for (const curve of CURVES) {
    const { privatePem, publicPem } = fixedKeyPair(curve);

    for (const hash of HASHES) {
      it(`signs the same bytes as before with ${curve.name} and ${hash}`, () => {
        const signature = browserSign.createSign(`RSA-${hash.toUpperCase()}`).update(MESSAGE).sign(privatePem);

        expect(createHash('sha256').update(signature).digest('hex')).toBe(RECORDED[`${curve.name}/${hash}`]);
        expect(createVerify(hash).update(MESSAGE).verify(publicPem, signature)).toBe(true);
        expect(browserSign.createVerify(`RSA-${hash.toUpperCase()}`).update(MESSAGE).verify(publicPem, signature)).toBe(
          true,
        );
      });
    }

    it(`verifies native ${curve.name} signatures and rejects a changed message`, () => {
      // Native OpenSSL picks a random nonce and does not normalize s, so both halves of the s range show up.
      for (let i = 0; i < 8; i++) {
        const signature = createSign('sha256').update(MESSAGE).sign(privatePem);

        expect(browserSign.createVerify('RSA-SHA256').update(MESSAGE).verify(publicPem, signature)).toBe(true);
        expect(browserSign.createVerify('RSA-SHA256').update(`${MESSAGE}!`).verify(publicPem, signature)).toBe(false);
      }
    });

    it(`refuses SHA-1 and MD5 for a ${curve.name} key`, () => {
      for (const algorithm of ['RSA-SHA1', 'RSA-MD5']) {
        const signer = browserSign.createSign(algorithm).update(MESSAGE);

        expect(() => signer.sign(privatePem)).toThrow('wrong private key type');
      }
    });

    it(`throws on a ${curve.name} signature that is not DER`, () => {
      const verifier = browserSign.createVerify('RSA-SHA256').update(MESSAGE);

      expect(() => verifier.verify(publicPem, Buffer.alloc(2 * curve.size, 1))).toThrow();
    });
  }
});

describe('browser RSA and DSA (unchanged code paths)', () => {
  const pairs = {
    rsa: generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs1', format: 'pem' },
    }),
    dsa: generateKeyPairSync('dsa', {
      modulusLength: 2048,
      divisorLength: 256,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    }),
  };

  for (const [type, { privateKey, publicKey }] of Object.entries(pairs)) {
    const algorithm = type === 'rsa' ? 'RSA-SHA256' : 'DSA-SHA256';

    it(`signs and verifies ${type} interoperably with native crypto`, () => {
      const signature = browserSign.createSign(algorithm).update(MESSAGE).sign(privateKey);

      expect(createVerify('sha256').update(MESSAGE).verify(publicKey, signature)).toBe(true);
      expect(browserSign.createVerify(algorithm).update(MESSAGE).verify(publicKey, signature)).toBe(true);
    });
  }
});

describe('browser ECDH (crypto.createECDH, ECDSA key generation in sshpk)', () => {
  for (const curve of CURVES) {
    it(`generates a ${curve.name} pair native crypto agrees with`, () => {
      const browser = browserECDH(curve.name);
      const publicKey = browser.generateKeys();
      const native = createECDH(curve.name);
      native.setPrivateKey(browser.getPrivateKey());

      expect(publicKey).toHaveLength(1 + 2 * curve.size);
      expect(publicKey[0]).toBe(4);
      expect(native.getPublicKey().toString('hex')).toBe(publicKey.toString('hex'));
      expect(browser.getPublicKey().toString('hex')).toBe(publicKey.toString('hex'));
    });

    it(`derives the same ${curve.name} shared secret as native crypto`, () => {
      const native = createECDH(curve.name);
      native.generateKeys();
      const browser = browserECDH(curve.name);
      browser.generateKeys();
      browser.setPrivateKey(browser.getPrivateKey('hex'), 'hex');

      expect(browser.computeSecret(native.getPublicKey()).toString('hex')).toBe(
        native.computeSecret(browser.getPublicKey()).toString('hex'),
      );
      expect(native.getPublicKey(undefined, 'compressed').toString('hex')).toBe(
        browserECDH(curve.name).setPrivateKey(native.getPrivateKey()).getPublicKey('hex', 'compressed'),
      );
    });
  }
});
