// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import CSelect from './c-select.vue';

beforeAll(() => {
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as never;
});

describe('CSelect', () => {
  it('shows the new options when the option list changes and searches only the new list', async () => {
    const wrapper = mount(CSelect, {
      props: {
        options: [{ label: 'French', value: 'fr' }, { label: 'German', value: 'de' }],
        value: 'fr',
        searchable: true,
      },
      global: { plugins: [createPinia()], stubs: { transition: false } },
    });
    const labels = () => wrapper.findAll('.c-select-dropdown-option').map(option => option.text().trim());
    expect(labels()).toEqual(['French', 'German']);

    await wrapper.setProps({ options: [{ label: 'English', value: 'en' }] });
    await vi.waitFor(() => expect(labels()).toEqual(['English']));

    await wrapper.find('.c-select-input').trigger('click');
    await wrapper.find('input.search-input').setValue('English');
    await vi.waitFor(() => expect(labels()).toEqual(['English']));
  });
});