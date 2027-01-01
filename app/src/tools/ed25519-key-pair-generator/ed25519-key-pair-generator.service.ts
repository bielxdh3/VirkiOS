import sshpk from 'sshpk';
import { encodePuttyPrivateKey, encodePuttyPublicKey } from '@/utils/putty-key';

export { generateKeyPair };

async function generateKeyPair(
  config: {
    password?: string;
    format?: sshpk.PrivateKeyFormatType | 'putty';
    comment?: string;
  } = {},
) {
  const privKey = sshpk.generatePrivateKey('ed25519');
  privKey.comment = config?.comment;

  const format = config.format ?? 'ssh';
  const pubKey = privKey.toPublic();
  const fingerprints = {
    fingerprint: pubKey.fingerprint('sha256').toString(),
    md5Fingerprint: pubKey.fingerprint('md5').toString(),
  };

  if (format === 'putty') {
    return {
      publicKey: encodePuttyPublicKey({ publicKey: pubKey, comment: config.comment }),
      privateKey: encodePuttyPrivateKey({ privateKey: privKey, comment: config.comment }),
      ...fingerprints,
    };
  }

  // Ed25519 PKCS#1 PEM has no valid public key encoding; RFC 8410 PKCS#8 is the
  // interoperable PEM representation for both halves.
  const pubFormat = format === 'pem' ? 'pkcs8' : format;
  let privFormat: sshpk.PrivateKeyFormatType = format === 'pem' ? 'pkcs8' : format;
  if (privFormat === 'ssh') {
    privFormat = 'ssh-private';
  }

  return {
    publicKey: pubKey.toString(pubFormat),
    privateKey: config?.password
      ? privKey.toString(privFormat, {
          passphrase: config?.password,
          comment: config?.comment,
        })
      : privKey.toString(privFormat, { comment: config?.comment }),
    ...fingerprints,
  };
}
