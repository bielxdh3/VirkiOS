// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { parse } from 'yaml';
import { postServerApi } from '../_server-api/server-api';
import Ping from './ping.vue';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const pt = parse(readFileSync(`${import.meta.dirname}/../../../locales/pt.yml`, 'utf8'));

vi.mock('../_server-api/server-api', () => ({
  postServerApi: vi.fn<typeof postServerApi>(),
  serverApiErrorMessage: () => 'API error',
}));

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
  },
});

const TableStub = defineComponent({
  setup(_, { slots }) {
    return () => h('table', slots.default?.());
  },
});

const InputStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('textarea', {
      value: props.value,
      onInput: (event: Event) => emit('update:value', (event.target as HTMLTextAreaElement).value),
    });
  },
});

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  setup(_, { emit, slots }) {
    return () => h('button', { onClick: () => emit('click') }, slots.default?.());
  },
});

describe('ping layout', () => {
  afterEach(() => vi.clearAllMocks());

  it('announces completed checks and checks with errors', async () => {
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: {
          tools: {
            ping: {
              texts: {
                'tag-ping-all': 'Ping all',
                'announcement-complete': 'Ping checks complete.',
                'announcement-errors': 'Ping checks completed with errors.',
              },
            },
          },
        },
      },
      missingWarn: false,
      fallbackWarn: false,
    } as never);
    const wrapper = mount(Ping, {
      global: {
        plugins: [i18n],
        stubs: {
          CInputText: InputStub,
          Space: SlotStub,
          FormItem: SlotStub,
          InputNumber: SlotStub,
          Button: ButtonStub,
          Progress: SlotStub,
          Divider: SlotStub,
          Table: TableStub,
          Tag: SlotStub,
        },
      },
    });
    const announcement = wrapper.get('[role="status"]');
    expect(announcement.attributes('aria-live')).toBe('polite');

    await wrapper.get('textarea').setValue('1.1.1.1');
    vi.mocked(postServerApi).mockResolvedValueOnce({ target: '1.1.1.1', reachable: true, ok: true });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(announcement.text()).toBe('Ping checks complete.');

    vi.mocked(postServerApi).mockResolvedValueOnce({
      target: '1.1.1.1',
      reachable: false,
      ok: false,
      error: 'API error',
    });
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(announcement.text()).toBe('Ping checks completed with errors.');
    wrapper.unmount();
  });

  it('uses Portuguese for the run-all action', () => {
    expect(pt.tools.ping.texts['tag-ping-all']).toBe('Verificar todos');
  });

  it('has the announcement texts in both languages', () => {
    const en = parse(readFileSync(`${import.meta.dirname}/../../../locales/en.yml`, 'utf8'));
    for (const texts of [pt.tools.ping.texts, en.tools.ping.texts]) {
      expect(texts['announcement-complete']).toBeTruthy();
      expect(texts['announcement-errors']).toBeTruthy();
    }
  });

  it('scrolls the results table inside its own wrapper, not the whole tool', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({
      target: '1.1.1.1',
      ip: '1.1.1.1',
      reachable: true,
      avg_rtt_ms: 32.8,
      packet_loss: 0,
      ok: true,
    });
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: {} }, missingWarn: false, fallbackWarn: false } as never);
    const wrapper = mount(Ping, {
      global: {
        plugins: [i18n],
        stubs: {
          CInputText: InputStub,
          Space: SlotStub,
          FormItem: SlotStub,
          InputNumber: SlotStub,
          Button: ButtonStub,
          Progress: SlotStub,
          Divider: SlotStub,
          Table: TableStub,
          Tag: SlotStub,
        },
      },
    });

    await wrapper.get('textarea').setValue('1.1.1.1');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('1.1.1.1');
    const scroller = wrapper.get('table').element.parentElement;
    expect(scroller?.hasAttribute('overflow-x-auto')).toBe(true);
    expect(scroller?.hasAttribute('max-w-full')).toBe(true);
    wrapper.unmount();
  });
});
