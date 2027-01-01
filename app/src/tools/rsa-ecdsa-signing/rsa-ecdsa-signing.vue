<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import sshpk from 'sshpk';
import { computedCatch } from '@/composable/computed/catchedComputed';
import TextareaCopyable from '@/components/TextareaCopyable.vue';

const { t } = useI18n();

const hashTypes = ['sha1', 'sha256', 'sha384', 'sha512', 'md5'];

const verifyText = ref('');
const verifySignature = ref('');
const verifyPublicKey = ref('');
// Verifying has no hash selector, so a signature is valid if it matches under any hash this page can sign with.
// It throws only when no hash could be tried at all, as with a signature that cannot be decoded.
function matchesSignature(publicKey: sshpk.Key, text: string, signature: string) {
  const errors: unknown[] = [];
  for (const hashType of hashTypes) {
    try {
      const verifier = publicKey.createVerify(hashType as sshpk.AlgorithmHashType);
      verifier.update(text);
      // Without the encoding, the base64 text itself would be taken as the signature bytes.
      if ((verifier as unknown as { verify(data: string, encoding: 'base64'): boolean }).verify(signature, 'base64')) {
        return true;
      }
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === hashTypes.length) {
    throw errors[0];
  }
  return false;
}

const [verifyOutput, verifyError] = computedCatch(
  () => matchesSignature(sshpk.parseKey(verifyPublicKey.value, 'auto'), verifyText.value, verifySignature.value),
  {
    defaultValue: undefined,
    defaultErrorMessage: 'Unable to verify your text',
  },
);

const signText = ref('');
const signPrivateKey = ref('');
const signPrivateKeyPassphrase = ref('');
const signHashType = ref('sha256');
// The browser crypto polyfill refuses SHA-1 and MD5 for ECDSA keys; say so instead of its generic "wrong private key type".
const ECDSA_REFUSED_HASHES = ['sha1', 'md5'];
const [signOutput, signError] = computedCatch(
  () => {
    const privateKey = sshpk.parsePrivateKey(signPrivateKey.value, 'auto', {
      passphrase: signPrivateKeyPassphrase.value,
    });
    if (privateKey.type === 'ecdsa' && ECDSA_REFUSED_HASHES.includes(signHashType.value)) {
      throw new Error('ECDSA keys cannot be signed with SHA-1 or MD5: choose SHA-256, SHA-384 or SHA-512.');
    }
    const s = privateKey.createSign(signHashType.value as sshpk.AlgorithmHashType);
    s.update(signText.value);
    const signature = s.sign();
    // sshpk rejects RSA hashes without an SSH encoding even when asked for ASN.1; its RSA part is already the ASN.1 bytes.
    const asn1 = signature.type === 'rsa'
      ? signature.part.sig.data.toString('base64')
      : signature.toString('asn1');
    let ssh = '';
    let sshError: string | undefined;
    try {
      ssh = signature.toString('ssh');
    } catch (error) {
      // A few hash algorithms (SHA-384 and MD5 for RSA, anything but SHA-1 for DSA) have no SSH signature encoding.
      sshError = error instanceof Error ? error.message : String(error);
    }
    return {
      asn1,
      ssh,
      sshError,
    };
  },
  {
    defaultValue: {
      asn1: '',
      ssh: '',
      sshError: undefined,
    },
    defaultErrorMessage: 'Unable to sign your text',
  },
);
</script>

<template>
  <div>
    <c-card :title="t('tools.rsa-ecdsa-signing.texts.title-sign')">
      <div>
        <c-input-text
          v-model:value="signText"
          :label="t('tools.rsa-ecdsa-signing.texts.label-your-text')"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-the-string-to-sign')"
          rows="4"
          multiline
          raw-text
          monospace
          autosize
          flex-1
        />
        <c-select
          v-model:value="signHashType"
          :label="t('tools.rsa-ecdsa-signing.texts.label-hash-type')"
          :options="hashTypes"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-select-the-hashing-algorithm')"
        />
        <div flex flex-1 flex-col gap-2>
          <c-input-text
            v-model:value="signPrivateKey"
            :label="t('tools.rsa-ecdsa-signing.texts.label-your-private-key')"
            :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-the-private-key-to-use-to-sign-message')"
            rows="5"
            multiline
            raw-text
            monospace
            autosize
            flex-1
          />

          <c-input-text
            v-model:value="signPrivateKeyPassphrase"
            :label="t('tools.rsa-ecdsa-signing.texts.label-your-private-key-password')"
            type="password"
            autocomplete="new-password"
            clearable
            raw-text
          />
        </div>
      </div>

      <c-alert
        v-if="signError && signPrivateKey !== ''"
        type="error"
        mt-12
        :title="t('tools.rsa-ecdsa-signing.texts.title-error-while-signing')"
      >
        {{ signError }}
      </c-alert>

      <n-form-item :label="t('tools.rsa-ecdsa-signing.texts.label-asn1-signature')" mt-3>
        <TextareaCopyable
          :value="signOutput?.asn1 || ''"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-asn1-signature')"
          multiline
          monospace
          readonly
          autosize
          mt-5
        />
      </n-form-item>
      <n-form-item :label="t('tools.rsa-ecdsa-signing.texts.label-ssh-signature')" mt-3>
        <TextareaCopyable
          :value="signOutput?.ssh || ''"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-ssg-signature')"
          multiline
          monospace
          readonly
          autosize
          mt-5
        />
      </n-form-item>
      <c-alert v-if="signOutput?.sshError && signPrivateKey !== ''" type="warning" mt-2>
        {{ signOutput.sshError }}
      </c-alert>
    </c-card>

    <c-card :title="t('tools.rsa-ecdsa-signing.texts.title-verify')">
      <div>
        <c-input-text
          v-model:value="verifyText"
          :label="t('tools.rsa-ecdsa-signing.texts.label-your-text-to-verify')"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-the-string-to-verify')"
          rows="4"
          multiline
          raw-text
          monospace
          autosize
          flex-1
        />

        <c-input-text
          v-model:value="verifySignature"
          :label="t('tools.rsa-ecdsa-signing.texts.label-associated-signature')"
          :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-text-signature')"
          rows="4"
          multiline
          raw-text
          monospace
          autosize
          flex-1
        />

        <div flex flex-1 flex-col gap-2>
          <c-input-text
            v-model:value="verifyPublicKey"
            :label="t('tools.rsa-ecdsa-signing.texts.label-public-key')"
            :placeholder="t('tools.rsa-ecdsa-signing.texts.placeholder-public-key')"
            rows="5"
            multiline
            raw-text
            monospace
            autosize
            flex-1
          />
        </div>
      </div>

      <c-alert
        v-if="verifyError && verifyPublicKey !== ''"
        type="error"
        mt-12
        :title="t('tools.rsa-ecdsa-signing.texts.title-error-while-verifying')"
      >
        {{ verifyError }}
      </c-alert>
      <c-alert
        v-if="verifyOutput === false && verifyPublicKey !== ''"
        type="error"
        mt-12
        :title="t('tools.rsa-ecdsa-signing.texts.title-signature-failed')"
      >
        {{ t('tools.rsa-ecdsa-signing.texts.tag-signature-is-not-valid-for-the-given-text') }}
      </c-alert>
      <n-alert
        v-if="verifyOutput === true && verifyPublicKey !== ''"
        type="success"
        mt-12
        :title="t('tools.rsa-ecdsa-signing.texts.title-signature-verified')"
      >
        {{ t('tools.rsa-ecdsa-signing.texts.tag-signature-is-valid-for-the-given-text') }}
      </n-alert>
    </c-card>
  </div>
</template>
