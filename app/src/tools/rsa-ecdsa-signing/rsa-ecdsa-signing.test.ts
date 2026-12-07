// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

vi.mock('vue-i18n', async orig => ({ ...(await orig<object>()), useI18n: () => ({ t: (k: string) => k }) }));

import RsaEcdsaSigning from './rsa-ecdsa-signing.vue';

// `nodePolyfills` rewrites `node:*` imports and `process` under Vitest; signatures here come from Node itself.
const nodeProcess: typeof process = Reflect.get(globalThis, 'process');
const { createSign, generateKeyPairSync } = nodeProcess.getBuiltinModule('node:crypto');

const rsa = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const ecdsa = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const TEXT = 'pay 10 to Alice';
const sign = (hash: string, privateKey: string) => createSign(hash).update(TEXT).sign(privateKey, 'base64');

const VERIFIED = 'tools.rsa-ecdsa-signing.texts.title-signature-verified';
const FAILED = 'tools.rsa-ecdsa-signing.texts.title-signature-failed';
const ERROR = 'tools.rsa-ecdsa-signing.texts.title-error-while-verifying';

const alert = { props: ['title'], template: '<div class="alert">{{ title }}</div>' };

async function verify(text: string, signature: string, publicKey: string) {
  const wrapper = mount(RsaEcdsaSigning, {
    global: {
      stubs: {
        'c-card': { template: '<div><slot /></div>' },
        'c-alert': alert,
        // naive-ui's `n-alert` registers itself as `Alert`.
        'Alert': alert,
        'c-input-text': true,
        'c-select': true,
        'n-form-item': true,
        'TextareaCopyable': true,
      },
    },
  });
  // The last three inputs of the page belong to the verify card: text, signature, public key.
  const inputs = wrapper.findAllComponents({ name: 'c-input-text' }).slice(-3);
  [text, signature, publicKey].forEach((value, index) => inputs[index].vm.$emit('update:value', value));
  await flushPromises();

  return wrapper.findAll('.alert').map(element => element.text());
}

describe('rsa-ecdsa-signing verification', () => {
  it.each([
    ['RSA', 'sha256', rsa],
    ['RSA', 'sha1', rsa],
    ['RSA', 'sha512', rsa],
    ['ECDSA', 'sha256', ecdsa],
    ['ECDSA', 'sha512', ecdsa],
  ])('reports a valid %s %s signature as verified', async (_type, hash, keys) => {
    expect(await verify(TEXT, sign(hash, keys.privateKey), keys.publicKey)).toEqual([VERIFIED]);
  });

  it.each([
    ['RSA', rsa],
    ['ECDSA', ecdsa],
  ])('reports an %s signature of another text as not valid', async (_type, keys) => {
    const signature = sign('sha256', keys.privateKey);

    expect(await verify('pay 1000 to Mallory', signature, keys.publicKey)).toEqual([FAILED]);
  });

  it('reports a made-up signature as not valid', async () => {
    expect(await verify(TEXT, 'bm90IGEgc2lnbmF0dXJl', rsa.publicKey)).toEqual([FAILED]);
  });

  it('shows only the error when the public key cannot be read', async () => {
    expect(await verify(TEXT, sign('sha256', rsa.privateKey), 'not a key')).toEqual([ERROR]);
  });
});
