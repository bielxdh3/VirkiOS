// Over plain HTTP, on anything but localhost, there is no `crypto.subtle`, and OpenPGP.js throws on import without it.
// This stand-in only computes digests. Every other call answers "not supported", which sends OpenPGP.js to its own
// JavaScript implementations. Import it before `openpgp`; in a secure context it does nothing.
import { sha1 } from '@noble/hashes/sha1';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2';

const DIGESTS: Record<string, (data: Uint8Array) => Uint8Array> = {
  'SHA-1': sha1,
  'SHA-256': sha256,
  'SHA-384': sha384,
  'SHA-512': sha512,
};

function notSupported() {
  return new DOMException('This WebCrypto operation needs a secure context (HTTPS)', 'NotSupportedError');
}

async function digest(algorithm: AlgorithmIdentifier, data: BufferSource) {
  const hash = DIGESTS[(typeof algorithm === 'string' ? algorithm : algorithm.name).toUpperCase()];
  if (!hash) {
    throw notSupported();
  }
  const bytes = ArrayBuffer.isView(data)
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    : new Uint8Array(data);
  return hash(bytes).slice().buffer;
}

const OTHER_OPERATIONS = [
  'decrypt',
  'deriveBits',
  'deriveKey',
  'encrypt',
  'exportKey',
  'generateKey',
  'importKey',
  'sign',
  'unwrapKey',
  'verify',
  'wrapKey',
];

if (globalThis.crypto && !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis.crypto, 'subtle', {
    configurable: true,
    value: {
      ...Object.fromEntries(OTHER_OPERATIONS.map((name) => [name, () => Promise.reject(notSupported())])),
      digest,
    },
  });
}
