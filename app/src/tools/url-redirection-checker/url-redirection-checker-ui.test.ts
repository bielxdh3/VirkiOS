// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import { postServerApi } from '../_server-api/server-api';
import UrlRedirectionChecker from './url-redirection-checker.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(), serverApiErrorMessage: () => 'API error' }));

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => parse(readFileSync(`${import.meta.dirname}/../../../locales/${name}.yml`, 'utf8'));
const pt = read('pt').tools['url-redirection-checker'].texts;
const en = read('en').tools['url-redirection-checker'].texts;

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});
const TableStub = defineComponent({ setup: (_, { slots }) => () => h('table', slots.default?.()) });
const InputStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('input', { value: props.value, onInput: (event: Event) => emit('update:value', (event.target as HTMLInputElement).value) });
  },
});
const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  props: { disabled: Boolean },
  setup(props, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, disabled: props.disabled, onClick: () => emit('click') }, slots.default?.());
  },
});

function mountChecker() {
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: { tools: { 'url-redirection-checker': { texts: { 'tag-inspect-redirect-chain': 'Inspect', 'tag-hop-number': '#', 'announcement-complete': 'Redirect chain ready.' } } } } },
    missingWarn: false,
    fallbackWarn: false,
  } as never);
  return mount(UrlRedirectionChecker, {
    global: {
      plugins: [i18n],
      stubs: {
        Form: SlotStub, FormItem: SlotStub, Input: InputStub, Select: SlotStub, InputNumber: SlotStub, Switch: SlotStub, Button: ButtonStub,
        Space: SlotStub, Alert: SlotStub, CAlert: SlotStub, CCard: SlotStub, Table: TableStub, Tag: SlotStub, InputCopyable: SlotStub, TextareaCopyable: SlotStub,
      },
    },
  });
}

const chain = { input_url: 'https://a.example/', final_url: 'https://b.example/', hop_count: 1, warnings: [], chain: [{ index: 1, url: 'https://a.example/', status_code: 301, duration_ms: 5, headers: {}, is_redirect: true, location: 'https://b.example/', body_truncated: false }] };

describe('url-redirection-checker announcements and headers', () => {
  afterEach(() => vi.clearAllMocks());

  it('announces a finished check and an error in a polite status region', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce(chain);
    const wrapper = mountChecker();
    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-live')).toBe('polite');
    await wrapper.get('input').setValue('https://a.example/');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(status.text()).toBe('Redirect chain ready.');

    vi.mocked(postServerApi).mockRejectedValueOnce(new Error('boom'));
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(status.text()).toBe('API error');
    wrapper.unmount();
  });

  it('labels the first table column with a hop number instead of a lone dash', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce(chain);
    const wrapper = mountChecker();
    await wrapper.get('input').setValue('https://a.example/');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(wrapper.get('th').text()).toBe('#');
    wrapper.unmount();
  });
});

describe('url-redirection-checker locale texts', () => {
  it('translates the max hops label and has the new texts in both languages', () => {
    expect(pt['label-max-hops']).toBe('Máx. de saltos:');
    expect(en['label-max-hops']).toBe('Max hops:');
    for (const texts of [pt, en]) {
      expect(texts['tag-hop-number']).toBeTruthy();
      expect(texts['announcement-complete']).toBeTruthy();
    }
  });
});
