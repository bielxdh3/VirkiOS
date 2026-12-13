// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import { postServerApi } from '../_server-api/server-api';
import HttpsTester from './https-tester.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(), serverApiErrorMessage: () => 'API error' }));

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => parse(readFileSync(`${import.meta.dirname}/../../../locales/${name}.yml`, 'utf8'));
const pt = read('pt').tools['https-tester'];
const en = read('en').tools['https-tester'];

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

// Renders the named "tab" slot (the tab header) next to the pane content, like n-tabs does.
const TabPaneStub = defineComponent({
  setup(_, { slots }) {
    return () => h('section', [h('div', { class: 'tab-header' }, slots.tab?.()), h('div', slots.default?.())]);
  },
});

// Mirrors n-tabs: v-model:value holds the active pane name.
const TabsStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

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
  setup(_, { attrs, emit, slots }) {
    return () => h('button', { ...attrs, onClick: () => emit('click') }, slots.default?.());
  },
});

const ValueStub = defineComponent({
  props: { label: { type: String, default: '' }, value: { type: [String, Number], default: '' } },
  setup(props) {
    return () => h('span', `${props.label} ${String(props.value)}`);
  },
});

function mountTester(texts: Record<string, string>) {
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: { tools: { 'https-tester': { texts } } } }, missingWarn: false, fallbackWarn: false } as never);
  return mount(HttpsTester, {
    global: {
      plugins: [i18n],
      stubs: {
        Tabs: TabsStub, TabPane: TabPaneStub, NAlert: SlotStub, NButton: ButtonStub, NCard: SlotStub, NSpace: SlotStub,
        NTag: SlotStub, NForm: SlotStub, CInputText: InputStub, InputCopyable: ValueStub, TextareaCopyable: ValueStub, CAlert: SlotStub,
      },
    },
  });
}

describe('https-tester keyboard access and translated status', () => {
  afterEach(() => vi.clearAllMocks());

  it('renders every tab header as a real button so Tab can reach it', () => {
    const wrapper = mountTester({ 'tab-certificate': 'Certificate', 'tab-hsts': 'HSTS', 'tab-http-https-redirect': 'Redirect', 'tab-http-https-redirect-short': 'Short' });
    const headers = wrapper.findAll('.tab-header button');
    expect(headers.map(button => button.find('.tab-long').text())).toEqual(['Certificate', 'HSTS', 'Redirect']);
    expect(headers.every(button => button.attributes('type') === 'button')).toBe(true);
    wrapper.unmount();
  });

  it('offers a short label for the longest tab so all three fit a 375 px tab bar', () => {
    const wrapper = mountTester({ 'tab-certificate': 'Certificate', 'tab-hsts': 'HSTS', 'tab-http-https-redirect': 'Long redirect label', 'tab-http-https-redirect-short': 'Short' });
    const redirect = wrapper.findAll('.tab-header button')[2]!;
    expect(redirect.find('.tab-long').text()).toBe('Long redirect label');
    expect(redirect.find('.tab-short').text()).toBe('Short');
    wrapper.unmount();
  });

  it.each([
    { ok: true, text: 'Passed' },
    { ok: false, text: 'Not passed' },
  ])('shows a translated result tag when ok is $ok', async ({ ok, text }) => {
    vi.mocked(postServerApi).mockResolvedValueOnce({ ok, hostname: 'public.example', port: 443, san: [] });
    const wrapper = mountTester({ 'tag-check-certificate': 'Check', 'title-result': 'Result', 'label-status-ok': 'Passed', 'label-status-failed': 'Not passed' });
    await wrapper.findAll('button').find(button => button.text() === 'Check')!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(text);
    expect(wrapper.text()).not.toMatch(/\bOK\b|\bFAILED\b/);
    wrapper.unmount();
  });

  it('tells assistive technology which tab is selected through aria-pressed', async () => {
    const wrapper = mountTester({ 'tab-certificate': 'Certificate', 'tab-hsts': 'HSTS', 'tab-http-https-redirect': 'Redirect', 'tab-http-https-redirect-short': 'Short' });
    const pressed = () => wrapper.findAll('.tab-header button').map(button => button.attributes('aria-pressed'));
    expect(pressed()).toEqual(['true', 'false', 'false']);

    wrapper.findComponent(TabsStub).vm.$emit('update:value', 'hsts');
    await flushPromises();
    expect(pressed()).toEqual(['false', 'true', 'false']);

    wrapper.findComponent(TabsStub).vm.$emit('update:value', 'redirect');
    await flushPromises();
    expect(pressed()).toEqual(['false', 'false', 'true']);
    wrapper.unmount();
  });

  it('keeps a gap between each input and its check button', () => {
    const wrapper = mountTester({ 'tag-check-certificate': 'Check' });
    const buttons = wrapper.findAll('button').filter(button => !button.classes().includes('tab-trigger'));
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every(button => button.element.parentElement!.classList.contains('mt-2'))).toBe(true);
    wrapper.unmount();
  });
});

describe('https-tester locale texts', () => {
  it('has a translated pass/fail tag in both languages', () => {
    expect(pt.texts['label-status-ok']).toBeTruthy();
    expect(pt.texts['label-status-failed']).toBeTruthy();
    expect(pt.texts['label-status-ok']).not.toBe('OK');
    expect(en.texts['label-status-ok']).toBeTruthy();
    expect(en.texts['label-status-failed']).toBeTruthy();
  });

  it('uses natural Portuguese labels', () => {
    expect(pt.texts['label-host']).toBe('Host:');
    expect(pt.texts['label-inc-subdomains']).toBe('Inclui subdomínios');
    expect(pt.texts['label-sub-alt-name']).toBe('Nome alternativo (SAN):');
    expect(pt.texts['label-preload']).toBe('Preload');
    expect(pt.texts['label-max-age']).toBe('Validade máxima (max-age)');
    expect(pt.texts['label-redirect-chain']).toBe('Sequência de saltos');
  });

  it('has a short redirect tab label in both languages', () => {
    for (const texts of [pt.texts, en.texts]) {
      expect(texts['tab-http-https-redirect-short']).toBe('HTTP → HTTPS');
    }
  });

  it('describes the redirect check without the wrong 302 promise', () => {
    expect(pt.description).not.toContain('302');
    expect(en.description).not.toContain('302');
  });
});
