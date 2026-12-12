// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import { defineComponent, h, nextTick } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import CInputText from '../../ui/c-input-text/c-input-text.vue';
import { downloadLinks } from './multi-link-downloader.service';
import MultiLinkDownloader from './multi-link-downloader.vue';

vi.mock('./multi-link-downloader.service', () => ({ downloadLinks: vi.fn<typeof downloadLinks>() }));
vi.mock('../_server-api/server-api', () => ({
  serverApiErrorMessage: (_error: unknown, translate: (key: string) => string) =>
    translate('tools.server-api.errors.network'),
}));

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  setup(_, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, onClick: () => emit('click') }, slots.default?.());
  },
});

describe('multi-link-downloader', () => {
  afterEach(() => vi.clearAllMocks());

  it('announces a download failure in a live region that exists before the error', async () => {
    vi.mocked(downloadLinks).mockRejectedValueOnce(new Error('network failure'));
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: {
          tools: {
            'multi-link-downloader': { texts: { 'tag-start-download': 'Start download', 'tag-clear': 'Clear' } },
            'server-api': { errors: { network: 'The server could not be reached.' } },
          },
        },
      },
    } as never);
    const wrapper = mount(MultiLinkDownloader, {
      global: {
        plugins: [i18n, createPinia()],
        stubs: { CCard: SlotStub, CAlert: SlotStub, NButton: ButtonStub },
      },
    });

    const region = wrapper.get('[role="alert"]');
    expect(region.attributes('aria-live')).toBe('assertive');
    expect(region.text()).toBe('');

    wrapper.findComponent(CInputText).vm.$emit('update:value', 'https://example.com/file.txt');
    await nextTick();
    const startButton = wrapper.get('button');
    expect(startButton.attributes('disabled')).toBeUndefined();
    await startButton.trigger('click');
    await flushPromises();

    expect(downloadLinks).toHaveBeenCalledOnce();
    expect(region.text()).toBe('The server could not be reached.');
    wrapper.unmount();
  });
});
