// The browser build of jose relies on WebCrypto, which has no secp256k1 curve.
// node-forge is patched with a secp256k1 ECDSA implementation, so ES256K keys
// and signatures are handled here with the same JWK and PEM shapes as jose.
import * as forge from 'node-forge';
import { Base64 } from 'js-base64';
import { sha256 } from '@noble/hashes/sha2';

export interface Es256kJwk {
  kty: 'EC';
  crv: 'secp256k1';
  x: string;
  y: string;
  d?: string;
}

const ecdsa = (forge.pki as any).ecdsa;
const asn1 = forge.asn1;
const SECP256K1_OID = '1.3.132.0.10';
const EC_PUBLIC_KEY_OID = '1.2.840.10045.2.1';
const COORDINATE_BYTES = 32;

function binaryToBytes(binary: string) {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBinary(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return binary;
}

function bytesToBase64Url(bytes: Uint8Array) {
  return Base64.fromUint8Array(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value: unknown, name: string) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`The JWK is missing "${name}".`);
  }
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const base64 = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error(`The JWK "${name}" value is not base64url encoded.`);
  }
  const bytes = Base64.toUint8Array(base64);
  if (bytes.length !== COORDINATE_BYTES) {
    throw new Error(`The JWK "${name}" value must be ${COORDINATE_BYTES} bytes long.`);
  }
  return bytes;
}

function padLeft(bytes: Uint8Array, length: number) {
  if (bytes.length > length) {
    throw new Error('The EC key value is too large.');
  }
  const padded = new Uint8Array(length);
  padded.set(bytes, length - bytes.length);
  return padded;
}

function parseJwk(input: unknown, requirePrivate: boolean) {
  if (typeof input !== 'object' || input === null) {
    throw new Error('The JWK must be an object.');
  }
  const jwk = input as Record<string, unknown>;
  if (jwk.kty !== 'EC' || jwk.crv !== 'secp256k1') {
    throw new Error('Only secp256k1 EC keys are supported.');
  }
  const x = base64UrlToBytes(jwk.x, 'x');
  const y = base64UrlToBytes(jwk.y, 'y');
  const d = requirePrivate ? base64UrlToBytes(jwk.d, 'd') : undefined;
  return { x, y, d };
}

function universal(type: number, constructed: boolean, value: any) {
  return asn1.create(asn1.Class.UNIVERSAL, type, constructed, value);
}

function oidNode(oid: string) {
  return universal(asn1.Type.OID, false, asn1.oidToDer(oid).getBytes());
}

function integerNode(value: number) {
  return universal(asn1.Type.INTEGER, false, asn1.integerToDer(value).getBytes());
}

function sequenceNode(...values: any[]) {
  return universal(asn1.Type.SEQUENCE, true, values);
}

function octetStringNode(binary: string) {
  return universal(asn1.Type.OCTETSTRING, false, binary);
}

function derToPem(label: string, derBinary: string) {
  return `-----BEGIN ${label}-----\n${forge.util.encode64(derBinary, 64)}\n-----END ${label}-----\n`;
}

function pemToDer(pem: string, label: string) {
  if (typeof pem !== 'string') {
    throw new Error(`The ${label} PEM must be a string.`);
  }
  const match = pem.match(new RegExp(`-----BEGIN ${label}-----([\\s\\S]*?)-----END ${label}-----`));
  if (!match) {
    throw new Error(`Invalid ${label} PEM.`);
  }
  const base64 = match[1].replace(/\s+/g, '');
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new Error(`Invalid ${label} PEM.`);
  }
  return forge.util.decode64(base64);
}

function publicKeyInfoNode(x: Uint8Array, y: Uint8Array) {
  const point = new Uint8Array(1 + 2 * COORDINATE_BYTES);
  point[0] = 0x04;
  point.set(x, 1);
  point.set(y, 1 + COORDINATE_BYTES);
  return sequenceNode(
    sequenceNode(oidNode(EC_PUBLIC_KEY_OID), oidNode(SECP256K1_OID)),
    universal(asn1.Type.BITSTRING, false, `\0${bytesToBinary(point)}`),
  );
}

function privateKeyInfoNode(d: Uint8Array) {
  const sec1 = sequenceNode(
    integerNode(1),
    octetStringNode(bytesToBinary(d)),
    asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0x0, true, [oidNode(SECP256K1_OID)]),
  );
  return sequenceNode(
    integerNode(0),
    sequenceNode(oidNode(EC_PUBLIC_KEY_OID), oidNode(SECP256K1_OID)),
    octetStringNode(asn1.toDer(sec1).getBytes()),
  );
}

function parseSec1PrivateKey(d: Uint8Array) {
  const sec1 = sequenceNode(
    integerNode(1),
    octetStringNode(bytesToBinary(d)),
    asn1.create(asn1.Class.CONTEXT_SPECIFIC, 0x0, true, [oidNode(SECP256K1_OID)]),
  );
  return ecdsa.ECPrivateKey.fromAsn1(sec1);
}

function publicJwkFromPoint(point: Uint8Array): Es256kJwk {
  if (point.length !== 1 + 2 * COORDINATE_BYTES || point[0] !== 0x04) {
    throw new Error('Invalid secp256k1 public key.');
  }
  return {
    kty: 'EC',
    crv: 'secp256k1',
    x: bytesToBase64Url(point.slice(1, 1 + COORDINATE_BYTES)),
    y: bytesToBase64Url(point.slice(1 + COORDINATE_BYTES)),
  };
}

export function generateEs256kKeyPair() {
  const { publicKey, privateKey } = ecdsa.generateKeyPair({ name: 'secp256k1' });
  const point = binaryToBytes(publicKey.getBytes());
  const d = padLeft(binaryToBytes(privateKey.getBytes()), COORDINATE_BYTES);
  const publicJwk = publicJwkFromPoint(point);
  const privateJwk: Es256kJwk = { ...publicJwk, d: bytesToBase64Url(d) };
  return {
    publicJwk,
    privateJwk,
    publicPem: derToPem('PUBLIC KEY', asn1.toDer(publicKeyInfoNode(
      base64UrlToBytes(publicJwk.x, 'x'),
      base64UrlToBytes(publicJwk.y, 'y'),
    )).getBytes()),
    privatePem: derToPem('PRIVATE KEY', asn1.toDer(privateKeyInfoNode(d)).getBytes()),
  };
}

export function es256kPublicJwkFromPem(pem: string): Es256kJwk {
  const der = pemToDer(pem, 'PUBLIC KEY');
  try {
    asn1.fromDer(der);
  } catch {
    throw new Error('Invalid PUBLIC KEY PEM.');
  }
  const publicKey = forge.pki.publicKeyFromPem(pem) as any;
  if (publicKey._curveName !== 'secp256k1') {
    throw new Error('Only secp256k1 EC keys are supported.');
  }
  return publicJwkFromPoint(binaryToBytes(publicKey.getBytes()));
}

export function es256kPublicPemFromJwk(input: unknown): string {
  const { x, y } = parseJwk(input, false);
  return derToPem('PUBLIC KEY', asn1.toDer(publicKeyInfoNode(x, y)).getBytes());
}

export function es256kPrivateJwkFromPem(pem: string): Es256kJwk {
  let sec1Der: string;
  if (typeof pem === 'string' && pem.includes('-----BEGIN PRIVATE KEY-----')) {
    const der = pemToDer(pem, 'PRIVATE KEY');
    let privateKeyInfo: any;
    try {
      privateKeyInfo = asn1.fromDer(der);
    } catch {
      throw new Error('Invalid PRIVATE KEY PEM.');
    }
    const algorithm = privateKeyInfo.value?.[1];
    const inner = privateKeyInfo.value?.[2];
    if (
      privateKeyInfo.type !== asn1.Type.SEQUENCE
      || !Array.isArray(algorithm?.value)
      || algorithm.value.length < 2
      || inner?.type !== asn1.Type.OCTETSTRING
      || typeof inner.value !== 'string'
    ) {
      throw new Error('Invalid PRIVATE KEY PEM.');
    }
    if (
      asn1.derToOid(algorithm.value[0].value) !== EC_PUBLIC_KEY_OID
      || asn1.derToOid(algorithm.value[1].value) !== SECP256K1_OID
    ) {
      throw new Error('Only secp256k1 EC keys are supported.');
    }
    sec1Der = inner.value;
  } else {
    sec1Der = pemToDer(pem, 'EC PRIVATE KEY');
  }

  let key: any;
  try {
    key = ecdsa.ECPrivateKey.fromAsn1(asn1.fromDer(sec1Der));
  } catch (error) {
    if (error instanceof Error && error.message.includes('unsupported curveName')) {
      throw new Error('Only secp256k1 EC keys are supported.');
    }
    throw new Error('Invalid EC private key PEM.');
  }
  if (key._curveName !== 'secp256k1') {
    throw new Error('Only secp256k1 EC keys are supported.');
  }
  const point = key._curve.getPublicKey(key._privateKey, false);
  return {
    ...publicJwkFromPoint(point),
    d: bytesToBase64Url(padLeft(binaryToBytes(key.getBytes()), COORDINATE_BYTES)),
  };
}

export function es256kPrivatePemFromJwk(input: unknown): string {
  const { d } = parseJwk(input, true);
  try {
    parseSec1PrivateKey(d!);
  } catch {
    throw new Error('Invalid secp256k1 private key.');
  }
  return derToPem('PRIVATE KEY', asn1.toDer(privateKeyInfoNode(d!)).getBytes());
}

function derSignatureToJose(derBinary: string) {
  let signature: any;
  try {
    signature = asn1.fromDer(derBinary);
  } catch {
    throw new Error('Invalid ECDSA signature.');
  }
  const integers = signature.value;
  if (
    signature.type !== asn1.Type.SEQUENCE
    || !Array.isArray(integers)
    || integers.length !== 2
    || integers.some((part: any) => part.type !== asn1.Type.INTEGER || typeof part.value !== 'string')
  ) {
    throw new Error('Invalid ECDSA signature.');
  }
  const encodeInteger = (binary: string) => {
    let bytes = binaryToBytes(binary);
    while (bytes.length > 1 && bytes[0] === 0) {
      bytes = bytes.slice(1);
    }
    if (bytes.length > COORDINATE_BYTES) {
      throw new Error('Invalid ECDSA signature.');
    }
    const padded = new Uint8Array(COORDINATE_BYTES);
    padded.set(bytes, COORDINATE_BYTES - bytes.length);
    return padded;
  };
  const raw = new Uint8Array(2 * COORDINATE_BYTES);
  raw.set(encodeInteger(integers[0].value), 0);
  raw.set(encodeInteger(integers[1].value), COORDINATE_BYTES);
  return bytesToBase64Url(raw);
}

export function signEs256kToken(privateJwkInput: unknown, payload: unknown) {
  const { d } = parseJwk(privateJwkInput, true);
  const key = parseSec1PrivateKey(d!);
  const encoder = new TextEncoder();
  const encode = (value: unknown) => bytesToBase64Url(encoder.encode(JSON.stringify(value)));
  const signingInput = `${encode({ alg: 'ES256K' })}.${encode(payload)}`;
  const digest = sha256(encoder.encode(signingInput));
  const derSignature = key.sign(bytesToBinary(digest));
  return `${signingInput}.${derSignatureToJose(derSignature)}`;
}