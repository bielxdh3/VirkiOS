/*
 * Password decryption adapted from officecrypto-tool (MIT):
 * https://github.com/zurmokeeper/officecrypto-tool
 * The standard and agile key derivation/decryption routines are adapted for this
 * browser-only path. XLSX.CFB reads the local OLE container; no file bytes leave
 * the page. See THIRD-PARTY-NOTICES.md for the source revision and license.
 */
import { createDecipheriv, createHash } from 'crypto';
import * as XLSX from 'xlsx';

export { OoxmlDecryptError, decryptOoxml };
export type { OoxmlDecryptFailure };

type OoxmlDecryptFailure = 'invalid-password' | 'unsupported-encryption' | 'corrupt';

class OoxmlDecryptError extends Error {
  constructor(readonly reason: OoxmlDecryptFailure, message: string) {
    super(message);
    this.name = 'OoxmlDecryptError';
  }
}

interface CfbEntry {
  content?: Uint8Array | number[];
}

type CfbContainer = object;

interface CfbReader {
  parse?: (data: Uint8Array) => CfbContainer;
  read?: (data: Uint8Array) => CfbContainer;
  find(container: CfbContainer, path: string): CfbEntry | null;
}

interface XlsxModule {
  CFB?: CfbReader;
  default?: { CFB?: CfbReader };
}

const xlsxModule = XLSX as unknown as XlsxModule;
const CFB = xlsxModule.CFB ?? xlsxModule.default?.CFB;
const STANDARD_KEY_BITS: Record<number, number> = { 0x660e: 128, 0x660f: 192, 0x6610: 256 };
const AGILE_BLOCK_KEYS = {
  key: new Uint8Array([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6]),
  verifierInput: new Uint8Array([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79]),
  verifierValue: new Uint8Array([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e]),
};
const AGILE_SEGMENT_BYTES = 4096;
const MAX_AGILE_SPIN_COUNT = 1_000_000;

interface StandardInfo {
  keyBits: number;
  salt: Uint8Array;
  encryptedVerifier: Uint8Array;
  encryptedVerifierHash: Uint8Array;
}

interface AgileCipherInfo {
  blockSize: number;
  keyBits: number;
  hashSize: number;
  cipherAlgorithm: string;
  cipherChaining: string;
  hashAlgorithm: string;
  salt: Uint8Array;
}

interface AgilePasswordKey extends AgileCipherInfo {
  spinCount: number;
  encryptedVerifierInput: Uint8Array;
  encryptedVerifierHash: Uint8Array;
  encryptedKey: Uint8Array;
}

interface AgileInfo {
  keyData: AgileCipherInfo;
  passwordKey: AgilePasswordKey;
}

function bytes(value: Uint8Array | number[]): Uint8Array {
  return value instanceof Uint8Array
    ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    : Uint8Array.from(value);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function viewOf(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

function sliceChecked(data: Uint8Array, start: number, length: number): Uint8Array {
  if (start < 0 || length < 0 || start + length > data.length) {
    throw new OoxmlDecryptError('corrupt', 'The Office encryption metadata is truncated.');
  }
  return data.subarray(start, start + length);
}

function readCfbStreams(data: Uint8Array): { info: Uint8Array; encryptedPackage: Uint8Array } {
  try {
    if (!CFB) {
      throw new OoxmlDecryptError('unsupported-encryption', 'This runtime does not provide an Office container reader.');
    }
    const parse = CFB.parse ?? CFB.read;
    if (!parse) {
      throw new OoxmlDecryptError('unsupported-encryption', 'This runtime does not provide an Office container parser.');
    }
    const container = parse.call(CFB, data);
    const info = CFB.find(container, '/EncryptionInfo')?.content;
    const encryptedPackage = CFB.find(container, '/EncryptedPackage')?.content;
    if (!info || !encryptedPackage) {
      throw new OoxmlDecryptError('corrupt', 'The encrypted Office streams are missing.');
    }
    return { info: bytes(info), encryptedPackage: bytes(encryptedPackage) };
  } catch (error) {
    if (error instanceof OoxmlDecryptError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new OoxmlDecryptError('corrupt', `The encrypted Office container is unreadable: ${detail}`);
  }
}

function u32le(value: number): Uint8Array {
  const output = new Uint8Array(4);
  new DataView(output.buffer).setUint32(0, value >>> 0, true);
  return output;
}

function utf16le(value: string): Uint8Array {
  const output = new Uint8Array(value.length * 2);
  const view = new DataView(output.buffer);
  for (let i = 0; i < value.length; i++) {
    view.setUint16(i * 2, value.charCodeAt(i), true);
  }
  return output;
}

function digest(algorithm: string, ...parts: Uint8Array[]): Uint8Array {
  const hash = createHash(algorithm.toLowerCase());
  for (const part of parts) {
    hash.update(part);
  }
  return new Uint8Array(hash.digest());
}

function aesEcbDecrypt(key: Uint8Array, input: Uint8Array): Uint8Array {
  if (input.length % 16 !== 0) {
    throw new OoxmlDecryptError('corrupt', 'The encrypted Office data is not block aligned.');
  }
  const algorithm = `aes-${key.length * 8}-ecb`;
  const decipher = createDecipheriv(algorithm, key, new Uint8Array(0));
  decipher.setAutoPadding(false);
  return concatBytes(new Uint8Array(decipher.update(input)), new Uint8Array(decipher.final()));
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left[i]! ^ right[i]!;
  }
  return difference === 0;
}

function isZip(data: Uint8Array): boolean {
  return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b
    && ((data[2] === 0x03 && data[3] === 0x04) || (data[2] === 0x05 && data[3] === 0x06));
}

function parseStandardInfo(info: Uint8Array): StandardInfo {
  const view = viewOf(info);
  if (info.length < 12) {
    throw new OoxmlDecryptError('corrupt', 'The Standard encryption metadata is truncated.');
  }
  const flags = view.getUint32(4, true) & 0x3f;
  const headerSize = view.getUint32(8, true);
  if (flags !== 0x24) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Office Standard encryption variant is not supported.');
  }
  if (headerSize < 20) {
    throw new OoxmlDecryptError('corrupt', 'The Standard encryption header is too small.');
  }

  const headerStart = 12;
  sliceChecked(info, headerStart, headerSize);
  const algorithmId = view.getUint32(headerStart + 8, true);
  const keyBits = STANDARD_KEY_BITS[algorithmId];
  const hashId = view.getUint32(headerStart + 12, true);
  const headerFlags = view.getUint32(headerStart, true) & 0x3f;
  if (!keyBits || hashId !== 0x8004 || headerFlags !== 0x24) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Office Standard cipher or hash is not supported.');
  }
  const declaredKeyBits = view.getUint32(headerStart + 16, true);
  if (declaredKeyBits && declaredKeyBits !== keyBits) {
    throw new OoxmlDecryptError('corrupt', 'The Office Standard key length does not match its cipher.');
  }

  const verifierStart = headerStart + headerSize;
  sliceChecked(info, verifierStart, 4);
  const saltSize = view.getUint32(verifierStart, true);
  if (saltSize !== 16) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Office Standard salt size is not supported.');
  }
  const salt = sliceChecked(info, verifierStart + 4, saltSize);
  const encryptedVerifier = sliceChecked(info, verifierStart + 4 + saltSize, 16);
  const verifierHashSizeOffset = verifierStart + 4 + saltSize + 16;
  sliceChecked(info, verifierHashSizeOffset, 4);
  const verifierHashSize = view.getUint32(verifierHashSizeOffset, true);
  const encryptedVerifierHash = info.subarray(verifierHashSizeOffset + 4);
  if (verifierHashSize < 20 || encryptedVerifierHash.length < verifierHashSize || encryptedVerifierHash.length % 16 !== 0) {
    throw new OoxmlDecryptError('corrupt', 'The Office Standard password verifier is malformed.');
  }
  return { keyBits, salt, encryptedVerifier, encryptedVerifierHash };
}

function deriveStandardKey(password: string, info: StandardInfo): Uint8Array {
  let value = digest('sha1', info.salt, utf16le(password));
  for (let i = 0; i < 50_000; i++) {
    value = digest('sha1', u32le(i), value);
  }
  const finalHash = digest('sha1', value, new Uint8Array(4));
  const outer = new Uint8Array(64).fill(0x36);
  const inner = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < finalHash.length; i++) {
    outer[i] = outer[i]! ^ finalHash[i]!;
    inner[i] = inner[i]! ^ finalHash[i]!;
  }
  const first = digest('sha1', outer);
  const second = digest('sha1', inner);
  return concatBytes(first, second).subarray(0, info.keyBits / 8);
}

function decryptStandard(infoBytes: Uint8Array, packageBytes: Uint8Array, password: string): Uint8Array {
  const info = parseStandardInfo(infoBytes);
  const key = deriveStandardKey(password, info);
  const verifier = aesEcbDecrypt(key, info.encryptedVerifier);
  const verifierHash = aesEcbDecrypt(key, info.encryptedVerifierHash);
  if (!equalBytes(digest('sha1', verifier), verifierHash.subarray(0, 20))) {
    throw new OoxmlDecryptError('invalid-password', 'The supplied password is incorrect.');
  }

  if (packageBytes.length < 8) {
    throw new OoxmlDecryptError('corrupt', 'The encrypted Office package is truncated.');
  }
  const packageView = viewOf(packageBytes);
  const plaintextSizeBig = packageView.getBigUint64(0, true);
  if (plaintextSizeBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new OoxmlDecryptError('unsupported-encryption', 'The Office package is too large to decrypt safely in this browser.');
  }
  const plaintextSize = Number(plaintextSizeBig);
  const ciphertext = packageBytes.subarray(8);
  if (plaintextSizeBig > BigInt(ciphertext.length)) {
    throw new OoxmlDecryptError('corrupt', 'The encrypted Office package declares more plaintext than its ciphertext can contain.');
  }
  const output = new Uint8Array(plaintextSize);
  let written = 0;
  for (let offset = 0; offset < ciphertext.length; offset += AGILE_SEGMENT_BYTES) {
    const end = Math.min(offset + AGILE_SEGMENT_BYTES, ciphertext.length);
    const chunk = ciphertext.subarray(offset, end);
    const padded = chunk.length % 16 === 0 ? chunk : concatBytes(chunk, new Uint8Array(16 - (chunk.length % 16)));
    const plaintext = aesEcbDecrypt(key, padded);
    const take = Math.min(plaintext.length, plaintextSize - written);
    if (take <= 0) {
      break;
    }
    output.set(plaintext.subarray(0, take), written);
    written += take;
  }
  if (written !== plaintextSize) {
    throw new OoxmlDecryptError('corrupt', 'The decrypted Office package is shorter than its declared size.');
  }
  return output;
}

function base64Bytes(value: string): Uint8Array {
  try {
    const binary = atob(value);
    const output = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      output[i] = binary.charCodeAt(i);
    }
    return output;
  } catch {
    throw new OoxmlDecryptError('corrupt', 'The Agile encryption metadata contains invalid base64.');
  }
}

function parseAgileInfo(info: Uint8Array): AgileInfo {
  if (info.length < 8) {
    throw new OoxmlDecryptError('corrupt', 'The Agile encryption metadata is truncated.');
  }
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(info.subarray(8));
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.getElementsByTagName('parsererror').length) {
    throw new OoxmlDecryptError('corrupt', 'The Agile encryption descriptor is not valid XML.');
  }
  const descendants = Array.from(document.getElementsByTagName('*'));
  const keyDataElement = descendants.find((element) => element.localName === 'keyData');
  const encryptedKeyElement = descendants.find((element) => element.localName === 'encryptedKey');
  if (!keyDataElement || !encryptedKeyElement) {
    throw new OoxmlDecryptError('corrupt', 'The Agile encryption descriptor is incomplete.');
  }
  const readAttributes = (element: Element) => {
    const number = (name: string) => {
      const value = Number(element.getAttribute(name));
      if (!Number.isSafeInteger(value) || value <= 0) {
        throw new OoxmlDecryptError('corrupt', `The Agile encryption descriptor has an invalid ${name}.`);
      }
      return value;
    };
    const text = (name: string) => {
      const value = element.getAttribute(name);
      if (!value) {
        throw new OoxmlDecryptError('corrupt', `The Agile encryption descriptor is missing ${name}.`);
      }
      return value;
    };
    return {
      blockSize: number('blockSize'),
      keyBits: number('keyBits'),
      hashSize: number('hashSize'),
      cipherAlgorithm: text('cipherAlgorithm'),
      cipherChaining: text('cipherChaining'),
      hashAlgorithm: text('hashAlgorithm'),
      salt: base64Bytes(text('saltValue')),
    };
  };
  const keyData = readAttributes(keyDataElement);
  const passwordKeyBase = readAttributes(encryptedKeyElement);
  const spinCount = Number(encryptedKeyElement.getAttribute('spinCount'));
  if (!Number.isSafeInteger(spinCount) || spinCount <= 0 || spinCount > MAX_AGILE_SPIN_COUNT) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Agile password work factor is not supported in the browser.');
  }
  const verifierInput = encryptedKeyElement.getAttribute('encryptedVerifierHashInput');
  const verifierHash = encryptedKeyElement.getAttribute('encryptedVerifierHashValue');
  const encryptedKey = encryptedKeyElement.getAttribute('encryptedKeyValue');
  if (!verifierInput || !verifierHash || !encryptedKey) {
    throw new OoxmlDecryptError('corrupt', 'The Agile password verifier is incomplete.');
  }
  return {
    keyData,
    passwordKey: {
      ...passwordKeyBase,
      spinCount,
      encryptedVerifierInput: base64Bytes(verifierInput),
      encryptedVerifierHash: base64Bytes(verifierHash),
      encryptedKey: base64Bytes(encryptedKey),
    },
  };
}

function agileHashName(name: string): string {
  const normalized = name.toLowerCase().replace(/-/g, '');
  if (
    normalized === 'sha1'
    || normalized === 'sha256'
    || normalized === 'sha384'
    || normalized === 'sha512'
  ) {
    return normalized;
  }
  throw new OoxmlDecryptError('unsupported-encryption', `The Agile hash ${name} is not supported.`);
}

function assertAgileCipher(info: AgileCipherInfo): void {
  if (info.cipherAlgorithm.toUpperCase() !== 'AES' || info.cipherChaining.toLowerCase() !== 'chainingmodecbc') {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Agile cipher mode is not supported.');
  }
  if (![128, 192, 256].includes(info.keyBits) || info.blockSize !== 16) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Agile key or block size is not supported.');
  }
  agileHashName(info.hashAlgorithm);
}

function agileDigest(hashAlgorithm: string, ...parts: Uint8Array[]): Uint8Array {
  // Agile repeats this hash up to a million times. Use the project's browser crypto polyfill
  // here so each iteration does not create and await a separate WebCrypto promise.
  return digest(agileHashName(hashAlgorithm), ...parts);
}

function deriveAgilePasswordHash(password: string, info: AgileCipherInfo, spinCount: number): Uint8Array {
  let value = agileDigest(info.hashAlgorithm, info.salt, utf16le(password));
  for (let i = 0; i < spinCount; i++) {
    value = agileDigest(info.hashAlgorithm, u32le(i), value);
  }
  return value;
}

function deriveAgileKey(info: AgileCipherInfo, passwordHash: Uint8Array, blockKey: Uint8Array): Uint8Array {
  const finalHash = agileDigest(info.hashAlgorithm, passwordHash, blockKey);
  const keySize = info.keyBits / 8;
  if (finalHash.length >= keySize) {
    return finalHash.subarray(0, keySize);
  }
  const padded = new Uint8Array(keySize).fill(0x36);
  padded.set(finalHash);
  return padded;
}

function deriveAgileIv(info: AgileCipherInfo, salt: Uint8Array, blockKey: Uint8Array | null): Uint8Array {
  const value = blockKey ? agileDigest(info.hashAlgorithm, salt, blockKey) : salt;
  if (value.length >= info.blockSize) {
    return value.subarray(0, info.blockSize);
  }
  const padded = new Uint8Array(info.blockSize).fill(0x36);
  padded.set(value);
  return padded;
}

function xorBytes(left: Uint8Array, right: Uint8Array): Uint8Array {
  const output = new Uint8Array(left.length);
  for (let i = 0; i < left.length; i++) {
    output[i] = left[i]! ^ right[i]!;
  }
  return output;
}

async function agileCbcDecryptNoPad(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new OoxmlDecryptError('unsupported-encryption', 'This browser does not provide WebCrypto for Office decryption.');
  }
  if (ciphertext.length === 0) {
    return new Uint8Array(0);
  }
  if (ciphertext.length % iv.length !== 0) {
    throw new OoxmlDecryptError('corrupt', 'The Agile encrypted data is not block aligned.');
  }
  const decryptKey = await subtle.importKey('raw', key as BufferSource, { name: 'AES-CBC' }, false, ['decrypt']);
  const encryptKey = await subtle.importKey('raw', key as BufferSource, { name: 'AES-CBC' }, false, ['encrypt']);
  const lastBlock = ciphertext.subarray(ciphertext.length - iv.length);
  const fullPadding = new Uint8Array(iv.length).fill(iv.length);
  const cbcEncrypted = new Uint8Array(await subtle.encrypt(
    { name: 'AES-CBC', iv: new Uint8Array(iv.length) as BufferSource },
    encryptKey,
    xorBytes(fullPadding, lastBlock) as BufferSource,
  ));
  const paddedCiphertext = concatBytes(ciphertext, cbcEncrypted.subarray(0, iv.length));
  const plaintext = new Uint8Array(await subtle.decrypt(
    { name: 'AES-CBC', iv: iv as BufferSource },
    decryptKey,
    paddedCiphertext as BufferSource,
  ));
  return plaintext.subarray(0, ciphertext.length);
}

async function decryptAgile(infoBytes: Uint8Array, packageBytes: Uint8Array, password: string): Promise<Uint8Array> {
  const info = parseAgileInfo(infoBytes);
  assertAgileCipher(info.keyData);
  assertAgileCipher(info.passwordKey);
  const passwordHash = deriveAgilePasswordHash(password, info.passwordKey, info.passwordKey.spinCount);
  const keyInput = deriveAgileKey(info.passwordKey, passwordHash, AGILE_BLOCK_KEYS.verifierInput);
  const inputIv = deriveAgileIv(info.passwordKey, info.passwordKey.salt, null);
  const verifierInput = await agileCbcDecryptNoPad(keyInput, inputIv, info.passwordKey.encryptedVerifierInput);
  const keyValue = deriveAgileKey(info.passwordKey, passwordHash, AGILE_BLOCK_KEYS.verifierValue);
  const valueIv = deriveAgileIv(info.passwordKey, info.passwordKey.salt, null);
  const verifierValue = await agileCbcDecryptNoPad(keyValue, valueIv, info.passwordKey.encryptedVerifierHash);
  const expectedHash = agileDigest(info.passwordKey.hashAlgorithm, verifierInput);
  if (!equalBytes(expectedHash.subarray(0, info.passwordKey.hashSize), verifierValue.subarray(0, info.passwordKey.hashSize))) {
    throw new OoxmlDecryptError('invalid-password', 'The supplied password is incorrect.');
  }

  const packageKey = deriveAgileKey(info.passwordKey, passwordHash, AGILE_BLOCK_KEYS.key);
  const intermediateKey = await agileCbcDecryptNoPad(
    packageKey,
    deriveAgileIv(info.passwordKey, info.passwordKey.salt, null),
    info.passwordKey.encryptedKey,
  );
  return decryptAgilePackage(packageBytes, info.keyData, intermediateKey.subarray(0, info.keyData.keyBits / 8));
}

async function decryptAgilePackage(packageBytes: Uint8Array, info: AgileCipherInfo, packageKey: Uint8Array): Promise<Uint8Array> {
  if (packageBytes.length < 8) {
    throw new OoxmlDecryptError('corrupt', 'The Agile encrypted package is truncated.');
  }
  const packageView = viewOf(packageBytes);
  const plaintextSizeBig = packageView.getBigUint64(0, true);
  if (plaintextSizeBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new OoxmlDecryptError('unsupported-encryption', 'The Office package is too large to decrypt safely in this browser.');
  }
  const plaintextSize = Number(plaintextSizeBig);
  const ciphertext = packageBytes.subarray(8);
  if (plaintextSizeBig > BigInt(ciphertext.length)) {
    throw new OoxmlDecryptError('corrupt', 'The encrypted Office package declares more plaintext than its ciphertext can contain.');
  }
  const output = new Uint8Array(plaintextSize);
  let written = 0;
  let index = 0;
  for (let offset = 0; offset < ciphertext.length; offset += AGILE_SEGMENT_BYTES) {
    const segment = ciphertext.subarray(offset, Math.min(offset + AGILE_SEGMENT_BYTES, ciphertext.length));
    const padded = segment.length % info.blockSize === 0
      ? segment
      : concatBytes(segment, new Uint8Array(info.blockSize - (segment.length % info.blockSize)));
    const iv = deriveAgileIv(info, info.salt, u32le(index));
    const plaintext = await agileCbcDecryptNoPad(packageKey, iv, padded);
    const take = Math.min(plaintext.length, plaintextSize - written);
    if (take > 0) {
      output.set(plaintext.subarray(0, take), written);
      written += take;
    }
    index++;
    if (written >= plaintextSize) {
      break;
    }
  }
  if (written !== plaintextSize) {
    throw new OoxmlDecryptError('corrupt', 'The decrypted Office package is shorter than its declared size.');
  }
  return output;
}

async function decryptOoxml(data: Uint8Array, password: string): Promise<Uint8Array> {
  const { info, encryptedPackage } = readCfbStreams(data);
  if (info.length < 4) {
    throw new OoxmlDecryptError('corrupt', 'The Office encryption version is missing.');
  }
  const encryptionView = viewOf(info);
  const majorVersion = encryptionView.getUint16(0, true);
  const minorVersion = encryptionView.getUint16(2, true);
  let decrypted: Uint8Array;
  if (minorVersion === 2) {
    decrypted = decryptStandard(info, encryptedPackage, password);
  } else if (majorVersion === 4 && minorVersion === 4) {
    decrypted = await decryptAgile(info, encryptedPackage, password);
  } else {
    throw new OoxmlDecryptError('unsupported-encryption', 'This Office encryption method is not supported.');
  }
  if (!isZip(decrypted)) {
    throw new OoxmlDecryptError('corrupt', 'Decryption did not produce a valid Office package.');
  }
  return decrypted;
}
