// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import { createI18n } from 'vue-i18n';
import { defineComponent, h, nextTick } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import CInputText from '../../ui/c-input-text/c-input-text.vue';
import { downloadLinks } from './multi-link-downloader.service';
import MultiLinkDownloader from './multi-link-downloader.vue';

vi.mock('./multi-link-downloader.service', () => ({ downloadLinks: vi.fn<typeof downloadLinks>() }));
vi.mock('../_server-api/server-api', () => ({ serverApiErrorMessage: () => 'API error' }));

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => parse(readFileSync(`${import.meta.dirname}/../../../locales/${name}.yml`, 'utf8'));
const pt = read('pt').tools['multi-link-downloader'].texts;
const en = read('en').tools['multi-link-downloader'].texts;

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

describe('multi-link-downloader announcements and texts', () => {
  afterEach(() => vi.clearAllMocks());

  it('announces in a polite status region that the download started', async () => {
    vi.mocked(downloadLinks).mockResolvedValueOnce();
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: { en: { tools: { 'multi-link-downloader': { texts: { 'tag-start-download': 'Start download', 'announcement-started': 'Download started.' } } } } },
      missingWarn: false,
      fallbackWarn: false,
    } as never);
    const wrapper = mount(MultiLinkDownloader, { global: { plugins: [i18n, createPinia()], stubs: { CCard: SlotStub, CAlert: SlotStub, NButton: ButtonStub } } });

    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-live')).toBe('polite');
    expect(status.text()).toBe('');

    wrapper.findComponent(CInputText).vm.$emit('update:value', 'https://example.com/file.txt');
    await nextTick();
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(status.text()).toBe('Download started.');
    wrapper.unmount();
  });

  it('uses "Limpar" for the clear button in Portuguese and has the announcement in both languages', () => {
    expect(pt['tag-clear']).toBe('Limpar');
    expect(pt['announcement-started']).toBeTruthy();
    expect(en['announcement-started']).toBeTruthy();
  });
});
