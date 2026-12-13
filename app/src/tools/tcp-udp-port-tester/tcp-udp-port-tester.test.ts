// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import { postServerApi } from '../_server-api/server-api';
import TcpUdpPortTester from './tcp-udp-port-tester.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(), serverApiErrorMessage: () => 'API error' }));
vi.mock('@/composable/queryParams', () => ({ useQueryParamOrStorage: ({ defaultValue }: { defaultValue: unknown }) => ref(defaultValue) }));

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => parse(readFileSync(`${import.meta.dirname}/../../../locales/${name}.yml`, 'utf8'));
const pt = read('pt').tools['tcp-udp-port-tester'].texts;
const en = read('en').tools['tcp-udp-port-tester'].texts;

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

const InputStub = defineComponent({
  props: { value: { type: [String, Number], default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('input', { value: props.value, onInput: (event: Event) => emit('update:value', (event.target as HTMLInputElement).value) });
  },
});

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  setup(_, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, onClick: () => emit('click') }, slots.default?.());
  },
});

const ValueStub = defineComponent({
  props: { value: { type: [String, Number], default: '' } },
  setup(props) {
    return () => h('span', String(props.value));
  },
});

function mountTester() {
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: {
      en: { tools: { 'tcp-udp-port-tester': { texts: { 'tag-check-port': 'Check', 'status-open': 'Open', 'port-not-allowed': 'This port cannot be checked.' } } } },
    },
    missingWarn: false,
    fallbackWarn: false,
  } as never);
  return mount(TcpUdpPortTester, {
    global: {
      plugins: [i18n],
      stubs: { Alert: SlotStub, Form: SlotStub, FormItem: SlotStub, Input: InputStub, InputNumber: InputStub, Button: ButtonStub, Card: SlotStub, Space: SlotStub, Tag: SlotStub, InputCopyable: ValueStub },
    },
  });
}

describe('tcp-udp-port-tester', () => {
  afterEach(() => vi.clearAllMocks());

  it('lets the host, port and button wrap on narrow screens instead of collapsing the port input', () => {
    const wrapper = mountTester();
    const row = wrapper.get('[data-test-id="target-row"]');
    expect(row.classes()).toContain('flex-wrap');
    const inputs = row.findAll('input');
    expect(inputs).toHaveLength(2);
    expect(inputs[0]!.classes()).toContain('min-w-48');
    expect(inputs[1]!.classes()).toContain('min-w-24');
    wrapper.unmount();
  });

  it('announces the result of a successful check in a polite status region', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({ host: 'public.example', port: 443, open: true, status: 'open' });
    const wrapper = mountTester();
    const status = wrapper.get('[role="status"]');
    expect(status.attributes('aria-live')).toBe('polite');
    await wrapper.findAll('input')[0]!.setValue('public.example');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(status.text()).toBe('public.example:443: Open');
    wrapper.unmount();
  });

  it('says a port outside the allowed list cannot be checked, without calling the server', async () => {
    const wrapper = mountTester();
    await wrapper.findAll('input')[0]!.setValue('public.example');
    await wrapper.findAll('input')[1]!.setValue('81');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(postServerApi).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('This port cannot be checked.');
    expect(wrapper.get('[role="status"]').text()).toBe('This port cannot be checked.');
    wrapper.unmount();
  });

  it('has the port-not-allowed text in both languages', () => {
    expect(pt['port-not-allowed']).toBeTruthy();
    expect(en['port-not-allowed']).toBeTruthy();
  });
});
