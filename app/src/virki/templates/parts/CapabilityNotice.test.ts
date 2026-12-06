// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeConfig } from '../fake-tool';
import { useCapabilities } from '../use-capabilities';
import CapabilityNotice from './CapabilityNotice.vue';
import { i18nPlugin, setup } from './test-utils';

beforeEach(setup);
afterEach(() => vi.unstubAllGlobals());

describe('CapabilityNotice and useCapabilities', () => {
  it('says what the browser lacks, in plain words, and nothing when all is there', () => {
    const lacking = mount(CapabilityNotice, { props: { missing: ['SharedArrayBuffer'] }, global: { plugins: [i18nPlugin()] } });
    expect(lacking.text()).toContain('este navegador não tem SharedArrayBuffer');
    const fine = mount(CapabilityNotice, { props: { missing: [] }, global: { plugins: [i18nPlugin()] } });
    expect(fine.find('.vk-why').exists()).toBe(false);
  });

  it('useCapabilities lists what is missing and blocks only then', () => {
    vi.stubGlobal('SharedArrayBuffer', undefined);
    const need = useCapabilities(fakeConfig({ capabilities: ['SharedArrayBuffer', 'WebAssembly'] }));
    expect(need.missing.value).toEqual(['SharedArrayBuffer']);
    expect(need.blocked.value).toBe(true);
    expect(useCapabilities(fakeConfig()).blocked.value).toBe(false);
  });
});
