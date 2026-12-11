// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { routeLocationKey } from 'vue-router';
import { createI18n } from 'vue-i18n';
import PrivacyBadge from './PrivacyBadge.vue';

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { vkParts: { privacy: 'Processed on your device', privacyThirdParty: 'Sends your IP address to a third-party site' } } } });
const badge = (meta: Record<string, unknown> | null) => mount(PrivacyBadge, { global: { plugins: [i18n], provide: meta ? { [routeLocationKey as symbol]: { meta } } : {} } });

describe('PrivacyBadge', () => {
  it('says the file stays on the device for a tool that calls nobody', () => {
    const w = badge({});
    expect(w.text()).toBe('Processed on your device');
    expect(w.find('[data-test="third-party"]').exists()).toBe(false);
  });

  it('says the IP goes to a third party for a tool that calls one (issue 56)', () => {
    const w = badge({ externAccessDescription: 'Calls example.com' });
    expect(w.text()).toBe('Sends your IP address to a third-party site');
    expect(w.find('[data-test="third-party"]').exists()).toBe(true);
  });

  it('works outside a route', () => expect(badge(null).text()).toBe('Processed on your device'));
});
