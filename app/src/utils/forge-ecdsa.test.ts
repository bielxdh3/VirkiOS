// ECDSA in node-forge comes from patches/node-forge@1.4.4.patch. The certificate parser, the certificate converter and
// the PDF signature checker reach it whenever a certificate carries an EC key.
import * as forge from 'node-forge';
import { describe, expect, it } from 'vitest';

const nodeProcess: typeof process = Reflect.get(globalThis, 'process');
const { Buffer } = nodeProcess.getBuiltinModule('node:buffer');
const { createECDH, createHash, createPublicKey, createSign, createVerify, generateKeyPairSync } =
  nodeProcess.getBuiltinModule('node:crypto');

const MESSAGE = 'VirkiOS signs this fixed message.';
const DIGEST = createHash('sha256').update(MESSAGE).digest('binary');
const EC_PUBLIC_KEY_OID = '2a8648ce3d0201';

// `signature` is the SHA-256 of the DER bytes, recorded from the elliptic-based ecdsa.js.
const CURVES = [
  {
    name: 'prime192v1',
    forgeName: 'p192',
    size: 24,
    oid: '2a8648ce3d030101',
    signature: 'a2dcd53b95c833266784a6380aea708177359fd6fe531cf31f44be40bec9e01e',
  },
  {
    name: 'secp224r1',
    forgeName: 'p224',
    size: 28,
    oid: '2b81040021',
    signature: '6d3d88eb2df96d39cfd5106e295f93f3355b34deeb9e5f2c06d742653d4c7434',
  },
  {
    name: 'prime256v1',
    forgeName: 'p256',
    size: 32,
    oid: '2a8648ce3d030107',
    signature: '9151b9ddd6065397e201cc05158a2c2a036c2dde8aa4d6ebc7dfc6fbfd6e682d',
  },
  {
    name: 'secp384r1',
    forgeName: 'p384',
    size: 48,
    oid: '2b81040022',
    signature: 'f595108dbfa3b9dc5e05d2a3039d70df371ec13d827cf246029a0355c51b4613',
  },
  {
    name: 'secp521r1',
    forgeName: 'p521',
    size: 66,
    oid: '2b81040023',
    signature: '7e3643e489ee65578f40e7516dacd531e135eaa88f08bf240ba5ee202fe919e9',
  },
  {
    name: 'secp256k1',
    forgeName: 'secp256k1',
    size: 32,
    oid: '2b8104000a',
    signature: '10602bcd08ad566cbd14f38b1ad618042454d458cd4ff57866e95e962926a553',
  },
];

function der(tag: number, ...parts: Uint8Array[]) {
  const body = Buffer.concat(parts);
  const length = body.length < 128 ? [body.length] : [0x81, body.length];
  return Buffer.concat([Buffer.from([tag, ...length]), body]);
}

// SEC1 and SPKI encodings of a key pair derived from a fixed scalar, so no private key is committed.
function fixedKeyPair({ name, size, oid }: (typeof CURVES)[number]) {
  const scalar = Buffer.from(
    createHash('sha512')
      .update(name)
      .digest()
      .toString('hex')
      .repeat(2)
      .slice(0, 2 * size),
    'hex',
  );
  if (size === 66) {
    scalar[0] = 0;
  }
  const ecdh = createECDH(name);
  ecdh.setPrivateKey(scalar);
  const point = ecdh.getPublicKey();
  const curveOid = der(0x06, Buffer.from(oid, 'hex'));
  const bitString = der(0x03, Buffer.from([0]), point);

  return {
    point,
    privateDer: der(0x30, der(0x02, Buffer.from([1])), der(0x04, scalar), der(0xa0, curveOid), der(0xa1, bitString)),
    publicDer: der(0x30, der(0x30, der(0x06, Buffer.from(EC_PUBLIC_KEY_OID, 'hex')), curveOid), bitString),
  };
}

const toPem = (label: string, bytes: Buffer) =>
  `-----BEGIN ${label}-----\n${bytes.toString('base64').replace(/.{64}(?=.)/g, '$&\n')}\n-----END ${label}-----\n`;
const parseAsn1 = (bytes: Buffer) => forge.asn1.fromDer(bytes.toString('binary'));
// The patch adds `ecdsa` to forge; its types do not know it.
const ecdsa = (forge.pki as any).ecdsa;

describe('node-forge ECDSA', () => {
  for (const curve of CURVES) {
    const { point, privateDer, publicDer } = fixedKeyPair(curve);
    const publicPem = toPem('PUBLIC KEY', publicDer);

    it(`reads and writes a ${curve.name} public key`, () => {
      const key = forge.pki.publicKeyFromPem(publicPem) as any;

      expect(key.toString()).toBe(point.toString('hex'));
      expect(Buffer.from(key.getBytes(), 'binary')).toEqual(point);
      expect(Buffer.from(key.toDer(), 'binary')).toEqual(publicDer);
    });

    it(`signs the same bytes as before with ${curve.name}`, () => {
      const key = ecdsa.ECPrivateKey.fromAsn1(parseAsn1(privateDer));
      const signature = Buffer.from(key.sign(DIGEST), 'binary');

      expect(createHash('sha256').update(signature).digest('hex')).toBe(curve.signature);
      expect(createVerify('sha256').update(MESSAGE).verify(createPublicKey(publicPem), signature)).toBe(true);
      expect(key.toPem()).toContain('BEGIN EC PRIVATE KEY');
      expect(key.toString()).toBe(Buffer.from(key.getBytes(), 'binary').toString('hex').replace(/^0/, ''));
    });

    it(`verifies a native ${curve.name} signature and rejects a changed digest`, () => {
      const signature = createSign('sha256')
        .update(MESSAGE)
        .sign(toPem('EC PRIVATE KEY', privateDer))
        .toString('binary');
      const key = forge.pki.publicKeyFromPem(publicPem) as any;

      expect(key.verify(DIGEST, signature)).toBe(true);
      expect(key.verify(createHash('sha256').update('other').digest('binary'), signature)).toBe(false);
      expect(() => key.verify(DIGEST, 'not DER')).toThrow();
    });

    it(`generates a ${curve.name} pair whose signatures verify`, () => {
      const { publicKey, privateKey } = ecdsa.generateKeyPair({ name: curve.forgeName });

      expect(publicKey.verify(DIGEST, privateKey.sign(DIGEST))).toBe(true);
    });
  }

  it('verifies with a curve given by explicit parameters', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ec', {
      namedCurve: 'brainpoolP256r1',
      paramEncoding: 'explicit',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const signature = createSign('sha256').update(MESSAGE).sign(privateKey).toString('binary');
    const key = forge.pki.publicKeyFromPem(publicKey) as any;

    expect(key.verify(DIGEST, signature)).toBe(true);
    expect(key.verify(createHash('sha256').update('other').digest('binary'), signature)).toBe(false);
    expect(() => key.toDer()).toThrow();
  });
});
