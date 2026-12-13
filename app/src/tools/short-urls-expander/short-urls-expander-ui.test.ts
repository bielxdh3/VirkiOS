// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import { postServerApi } from '../_server-api/server-api';
import ShortUrlsExpander from './short-urls-expander.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(), serverApiErrorMessage: () => 'API error' }));

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => parse(readFileSync(`${import.meta.dirname}/../../../locales/${name}.yml`, 'utf8'));
const pt = read('pt').tools['short-urls-expander'].texts;
const en = read('en').tools['short-urls-expander'].texts;

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

const InputStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('textarea', { value: props.value, onInput: (event: Event) => emit('update:value', (event.target as HTMLTextAreaElement).value) });
  },
});

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  setup(_, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, onClick: () => emit('click') }, slots.default?.());
  },
});

function mountExpander() {
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: { tools: { 'short-urls-expander': { texts: { 'tag-expand-all': 'Expand all', 'announcement-complete': 'Expansion finished.' } } } } },
    missingWarn: false,
    fallbackWarn: false,
  } as never);
  return mount(ShortUrlsExpander, {
    global: { plugins: [i18n], stubs: { NAlert: SlotStub, NButton: ButtonStub, NTable: SlotStub, NSpace: SlotStub, CCard: SlotStub, CInputText: InputStub, InputCopyable: SlotStub } },
  });
}

describe('short-urls-expander announcements', () => {
  afterEach(() => vi.clearAllMocks());

  it('announces the finished expansion in a polite status region', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({ results: [{ short: 'https://short.example/a', expanded: 'https://example.com/', ok: true, status: 'expanded' }] });
    const wrapper = mountExpander();
    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-live')).toBe('polite');
    await wrapper.get('textarea').setValue('https://short.example/a');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(status.text()).toBe('Expansion finished.');
    wrapper.unmount();
  });

  it('announces a request error', async () => {
    vi.mocked(postServerApi).mockRejectedValueOnce(new Error('boom'));
    const wrapper = mountExpander();
    await wrapper.get('textarea').setValue('https://short.example/a');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.get('[role="status"]').text()).toBe('API error');
    wrapper.unmount();
  });
});

describe('short-urls-expander locale texts', () => {
  it('spells the CSV button correctly in English', () => {
    expect(en['tag-download-resuls-as-csv']).toBe('Download results as CSV');
  });

  it('explains a failed row in plain language in both languages', () => {
    expect(pt.failed).toBe('Falhou: não foi possível expandir esta URL.');
    expect(en.failed).toBe('Failed: this URL could not be expanded.');
  });

  it('has the announcement text in both languages', () => {
    expect(pt['announcement-complete']).toBeTruthy();
    expect(en['announcement-complete']).toBeTruthy();
  });
});
