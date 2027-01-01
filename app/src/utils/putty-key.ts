import { Buffer } from 'node:buffer';
import forge from 'node-forge';
import type sshpk from 'sshpk';

function algorithmFor(key: sshpk.Key | sshpk.PrivateKey) {
  if (key.type === 'rsa') {
    return 'ssh-rsa';
  }
  if (key.type === 'ed25519') {
    return 'ssh-ed25519';
  }
  if (key.type === 'ecdsa' && key.curve) {
    return `ecdsa-sha2-${key.curve}`;
  }
  throw new Error(`Unsupported PuTTY key type: ${key.type}`);
}

function sanitizeComment(comment: string) {
  return comment.replace(/[\r\n]+/g, ' ');
}

function sshString(value: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(value.length, 0);
  return Buffer.concat([length, value]);
}

function readSshStrings(value: Buffer) {
  const strings: Buffer[] = [];
  let offset = 0;

  while (offset + 4 <= value.length) {
    const length = value.readUInt32BE(offset);
    offset += 4;

    if (offset + length > value.length) {
      throw new Error('Invalid SSH key data');
    }

    strings.push(value.subarray(offset, offset + length));
    offset += length;
  }

  if (offset !== value.length) {
    throw new Error('Invalid SSH key data');
  }

  return strings;
}

function base64Lines(value: Buffer) {
  const encoded = value.toString('base64');
  return encoded.match(/.{1,64}/g) ?? [];
}

function hmacSha1(key: Buffer, value: Buffer) {
  const hmac = forge.hmac.create();
  hmac.start('sha1', key.toString('binary'));
  hmac.update(value.toString('binary'));
  return hmac.digest().toHex();
}

function ppkMac(algorithm: string, comment: string, publicBlob: Buffer, privateBlob: Buffer) {
  const macKey = forge.md.sha1.create();
  macKey.update('putty-private-key-file-mac-key');
  const key = Buffer.from(macKey.digest().getBytes(), 'binary');

  return hmacSha1(
    key,
    Buffer.concat([
      sshString(Buffer.from(algorithm, 'ascii')),
      sshString(Buffer.from('none', 'ascii')),
      sshString(Buffer.from(comment, 'utf8')),
      sshString(publicBlob),
      sshString(privateBlob),
    ]),
  );
}

function formatPpk(algorithm: string, comment: string, publicBlob: Buffer, privateBlob?: Buffer) {
  const lines = [
    `PuTTY-User-Key-File-2: ${algorithm}`,
    'Encryption: none',
    `Comment: ${comment}`,
  ];
  const publicLines = base64Lines(publicBlob);
  lines.push(`Public-Lines: ${publicLines.length}`, ...publicLines);

  if (privateBlob) {
    const privateLines = base64Lines(privateBlob);
    lines.push(
      `Private-Lines: ${privateLines.length}`,
      ...privateLines,
      `Private-MAC: ${ppkMac(algorithm, comment, publicBlob, privateBlob)}`,
    );
  }

  return `${lines.join('\n')}\n`;
}

export function encodePuttyPublicKey({ publicKey, comment = '' }: { publicKey: sshpk.Key; comment?: string }) {
  const publicBlob = Buffer.from(publicKey.toBuffer('rfc4253'));
  return formatPpk(algorithmFor(publicKey), sanitizeComment(comment), publicBlob);
}

export function encodePuttyPrivateKey({ privateKey, comment = '' }: { privateKey: sshpk.PrivateKey; comment?: string }) {
  const algorithm = algorithmFor(privateKey);
  const publicBlob = Buffer.from(privateKey.toPublic().toBuffer('rfc4253'));
  const parts = readSshStrings(Buffer.from(privateKey.toBuffer('rfc4253')));
  let privateBlob: Buffer;

  if (privateKey.type === 'rsa') {
    // sshpk writes RSA private keys as alg, n, e, d, iqmp, p, q.
    if (parts.length !== 7) {
      throw new Error('Unsupported RSA private key');
    }

    const d = parts[3];
    const iqmp = parts[4];
    const p = parts[5];
    const q = parts[6];
    if (!d || !iqmp || !p || !q) {
      throw new Error('Unsupported RSA private key');
    }
    privateBlob = Buffer.concat([d, p, q, iqmp].map(sshString));
  } else if (privateKey.type === 'ecdsa') {
    // sshpk writes ECDSA private keys as alg, curve, Q, d.
    const d = parts[3];
    if (parts.length !== 4 || !d) {
      throw new Error('Unsupported ECDSA private key');
    }
    privateBlob = sshString(d);
  } else if (privateKey.type === 'ed25519') {
    // sshpk writes Ed25519 private keys as alg, A (public key), k (64-byte seed + public key).
    const k = parts[2];
    if (parts.length !== 3 || !k || k.length !== 64) {
      throw new Error('Unsupported Ed25519 private key');
    }
    privateBlob = sshString(k);
  } else {
    throw new Error(`Unsupported PuTTY key type: ${privateKey.type}`);
  }

  return formatPpk(algorithm, sanitizeComment(comment), publicBlob, privateBlob);
}