import { pki } from 'node-forge';
import workerScript from 'node-forge/dist/prime.worker.min?url';
import sshpk from 'sshpk';
import { encodePuttyPrivateKey, encodePuttyPublicKey } from '@/utils/putty-key';

export { generateKeyPair };

function generateRawPairs({ bits = 2048 }) {
  return new Promise<pki.rsa.KeyPair>((resolve, reject) =>
    pki.rsa.generateKeyPair({ bits, workerScript }, (err, keyPair) => {
      if (err) {
        reject(err);
        return;
      }

      resolve(keyPair);
    }),
  );
}

async function generateKeyPair(
  config: {
    bits?: number;
    password?: string;
    format?: sshpk.PrivateKeyFormatType | 'putty';
    comment?: string;
  } = {},
) {
  const { privateKey, publicKey } = await generateRawPairs(config);

  const privateUnencryptedKeyPem = pki.privateKeyToPem(privateKey);

  if (config?.format === 'pem') {
    const publicKeyPEM = pki.publicKeyToPem(publicKey);
    const parsedPubicKey = sshpk.parseKey(publicKeyPEM);
    return {
      publicKey: publicKeyPEM,
      fingerprint: publicKey ? parsedPubicKey.fingerprint('sha256').toString() : '',
      md5Fingerprint: publicKey ? parsedPubicKey.fingerprint('md5').toString() : '',
      privateKey: config?.password
        ? pki.encryptRsaPrivateKey(privateKey, config.password, { legacy: true, algorithm: 'aes256' })
        : privateUnencryptedKeyPem,
    };
  }

  const privKey = sshpk.parsePrivateKey(privateUnencryptedKeyPem);
  privKey.comment = config?.comment;
  const pubKey = privKey.toPublic();
  const format = config.format ?? 'ssh';
  if (format === 'putty') {
    return {
      publicKey: encodePuttyPublicKey({ publicKey: pubKey, comment: config.comment }),
      privateKey: encodePuttyPrivateKey({ privateKey: privKey, comment: config.comment }),
      fingerprint: pubKey.fingerprint('sha256').toString(),
      md5Fingerprint: pubKey.fingerprint('md5').toString(),
    };
  }

  const pubFormat: sshpk.KeyFormatType = format;
  let privFormat: sshpk.PrivateKeyFormatType = format;
  if (privFormat === 'ssh') {
    privFormat = 'ssh-private';
  }

  return {
    publicKey: pubKey.toString(pubFormat),
    fingerprint: pubKey.fingerprint('sha256').toString(),
    md5Fingerprint: pubKey.fingerprint('md5').toString(),
    privateKey: config?.password
      ? privKey.toString(privFormat, { passphrase: config?.password, comment: config?.comment })
      : privKey.toString(privFormat, { comment: config?.comment }),
  };
}
