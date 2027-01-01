import sshpk from 'sshpk';
import { encodePuttyPrivateKey, encodePuttyPublicKey } from '@/utils/putty-key';

export { generateKeyPair };

async function generateKeyPair(
  config: {
    password?: string;
    format?: sshpk.PrivateKeyFormatType | 'putty';
    curve?: sshpk.CurveType;
    comment?: string;
  } = {},
) {
  const privKey = sshpk.generatePrivateKey('ecdsa', {
    curve: config?.curve,
  });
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

  const pubFormat = format;
  let privFormat: sshpk.PrivateKeyFormatType = format;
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
