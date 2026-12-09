// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { NMessageProvider } from 'naive-ui';
import { createPinia } from 'pinia';
import { defineComponent, h } from 'vue';

vi.mock('vue-i18n', async orig => ({ ...(await orig<object>()), useI18n: () => ({ t: (k: string) => k }) }));

// openpgp's Uint8Array checks fail across jsdom realms; rendering needs no crypto.
vi.mock('openpgp', () => ({ config: {} }));

import PgpEncryption from './pgp-encryption/pgp-encryption.vue';
import RsaEcdsaSigning from './rsa-ecdsa-signing/rsa-ecdsa-signing.vue';
import RsaEncryption from './rsa-encryption/rsa-encryption.vue';

// The private key passphrase must never be shown in clear text, nor offered to the browser's password autofill.
describe.each([
  ['pgp-encryption', PgpEncryption],
  ['rsa-ecdsa-signing', RsaEcdsaSigning],
  ['rsa-encryption', RsaEncryption],
] as const)('%s', (name, component) => {
  it('renders the private key passphrase inputs masked', () => {
    const wrapper = mount(defineComponent({ render: () => h(NMessageProvider, null, () => h(component)) }), { attachTo: document.body, global: { plugins: [createPinia()] } });
    const fields = wrapper.findAllComponents({ name: 'c-input-text' }).filter(field => String(field.props('label')).includes('private-key-password'));
    expect(fields.length, name).toBeGreaterThan(0);
    for (const field of fields) {
      const input = field.find('input');
      expect(input.attributes('type'), name).toBe('password');
      expect(input.attributes('autocomplete'), name).toBe('new-password');
    }
    wrapper.unmount();
  });
});
