import type { JsonWebKey } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  es256kPrivateJwkFromPem,
  es256kPrivatePemFromJwk,
  es256kPublicJwkFromPem,
  es256kPublicPemFromJwk,
  generateEs256kKeyPair,
  signEs256kToken,
} from './jwt-generator.es256k';

// `nodePolyfills` under Vitest rewrites node:* imports, so reach Node's real
// crypto through the process object instead.
const nodeProcess: typeof process = Reflect.get(globalThis, 'process');
const { Buffer } = nodeProcess.getBuiltinModule('node:buffer');
const { createPrivateKey, createPublicKey, generateKeyPairSync, verify } =
  nodeProcess.getBuiltinModule('node:crypto');

const pemBody = (pem: string) => pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
const jwkInput = (jwk: object) => ({ key: jwk as unknown as JsonWebKey, format: 'jwk' as const });

describe('JWT generator ES256K keys', () => {
  it('generates a secp256k1 key pair in JWK and PEM form that Node crypto reads', () => {
    const { publicJwk, privateJwk, publicPem, privatePem } = generateEs256kKeyPair();

    expect(publicJwk.kty).toBe('EC');
    expect(publicJwk.crv).toBe('secp256k1');
    expect(publicJwk.d).toBeUndefined();
    expect(privateJwk.d).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(publicPem).toContain('-----BEGIN PUBLIC KEY-----');
    expect(privatePem).toContain('-----BEGIN PRIVATE KEY-----');

    const publicKey = createPublicKey(jwkInput(publicJwk));
    const privateKey = createPrivateKey(jwkInput(privateJwk));
    expect(pemBody(publicKey.export({ type: 'spki', format: 'pem' }) as string)).toBe(pemBody(publicPem));
    expect(pemBody(createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }) as string))
      .toBe(pemBody(publicPem));

    const fromPrivatePem = createPrivateKey(privatePem);
    expect(pemBody(createPublicKey(fromPrivatePem).export({ type: 'spki', format: 'pem' }) as string))
      .toBe(pemBody(publicPem));
  });

  it('converts both ways between JWK and PEM without changing the key', () => {
    const { publicJwk, privateJwk, publicPem, privatePem } = generateEs256kKeyPair();

    expect(es256kPublicJwkFromPem(publicPem)).toEqual(publicJwk);
    expect(es256kPrivateJwkFromPem(privatePem)).toEqual(privateJwk);
    expect(pemBody(es256kPublicPemFromJwk(publicJwk))).toBe(pemBody(publicPem));
    expect(pemBody(es256kPrivatePemFromJwk(privateJwk))).toBe(pemBody(privatePem));
    expect(es256kPublicJwkFromPem(es256kPublicPemFromJwk(publicJwk))).toEqual(publicJwk);
    expect(es256kPrivateJwkFromPem(es256kPrivatePemFromJwk(privateJwk))).toEqual(privateJwk);
  });

  it('signs a compact ES256K JWT whose raw signature Node crypto verifies', () => {
    const { publicJwk, privateJwk } = generateEs256kKeyPair();
    const payload = { sub: 'user-1', roles: ['admin', 'ops'], active: true, attempts: 3 };

    const token = signEs256kToken(privateJwk, payload);
    const parts = token.split('.');
    expect(parts).toHaveLength(3);
    expect(JSON.parse(Buffer.from(parts[0], 'base64url').toString())).toEqual({ alg: 'ES256K' });
    expect(JSON.parse(Buffer.from(parts[1], 'base64url').toString())).toEqual(payload);

    const signature = Buffer.from(parts[2], 'base64url');
    expect(signature).toHaveLength(64);
    const signingInput = `${parts[0]}.${parts[1]}`;
    const publicKey = createPublicKey(jwkInput(publicJwk));
    expect(
      verify('sha256', Buffer.from(signingInput), { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature),
    ).toBe(true);
    expect(
      verify('sha256', Buffer.from(`${signingInput}!`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature),
    ).toBe(false);
  });

  it('rejects other curves and incomplete keys with clear errors', () => {
    const { publicJwk } = generateEs256kKeyPair();
    const { privateKey } = generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });

    expect(() => es256kPublicJwkFromPem(privateKey)).toThrow('Invalid PUBLIC KEY PEM.');
    expect(() => es256kPrivateJwkFromPem(privateKey)).toThrow('Only secp256k1 EC keys are supported.');
    expect(() => es256kPublicPemFromJwk({ kty: 'EC', crv: 'P-256', x: '', y: '' }))
      .toThrow('Only secp256k1 EC keys are supported.');
    expect(() => es256kPrivatePemFromJwk(publicJwk)).toThrow('The JWK is missing "d".');
    expect(() => signEs256kToken(publicJwk, {})).toThrow('The JWK is missing "d".');
  });
});