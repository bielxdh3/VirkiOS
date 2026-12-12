// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import { postServerApi } from '../_server-api/server-api';
import ShortUrlsExpander from './short-urls-expander.vue';

vi.mock('../_server-api/server-api', () => ({ postServerApi: vi.fn<typeof postServerApi>(),serverApiErrorMessage: () => 'API error' }));

const SlotStub = defineComponent({
  setup(_, { slots }) {
    return () => h('div', slots.default?.());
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

describe('short-urls-expander HTTPS fallback', () => {
  afterEach(() => vi.clearAllMocks());

  it('shows the HTTPS fallback reason instead of reporting a redirect expansion', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({
      results: [
        {
          short: 'http://short.example/',
          expanded: null,
          ok: true,
          status: 'no_redirect',
          https_fallback: true,
        },
      ],
    });
    const i18n = createI18n({
      legacy: false,
      locale: 'en',
      messages: {
        en: {
          tools: {
            'short-urls-expander': {
              texts: {
                'label-short-urls-to-expand': 'Short URLs',
                'tag-expand-all': 'Expand all',
                'https-fallback': 'HTTP timed out; HTTPS was checked directly.',
              },
            },
          },
        },
      },
      missingWarn: false,
      fallbackWarn: false,
    } as never);
    const wrapper = mount(ShortUrlsExpander, {
      global: {
        plugins: [i18n],
        stubs: {
          NAlert: SlotStub,
          NButton: ButtonStub,
          NTable: SlotStub,
          NSpace: SlotStub,
          CCard: SlotStub,
          CInputText: InputStub,
          InputCopyable: ValueStub,
        },
      },
    });

    await wrapper.get('textarea').setValue('http://short.example/');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('HTTP timed out; HTTPS was checked directly.');
    expect(wrapper.text()).not.toContain('Expanded');
    wrapper.unmount();
  });

  it('scrolls the results table inside its own wrapper, not the whole tool', async () => {
    vi.mocked(postServerApi).mockResolvedValueOnce({
      results: [{ short: 'https://short.example/a', expanded: 'https://example.com/long', ok: true, status: 'expanded' }],
    });
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en: {} }, missingWarn: false, fallbackWarn: false } as never);
    const wrapper = mount(ShortUrlsExpander, {
      global: {
        plugins: [i18n],
        stubs: {
          NAlert: SlotStub,
          NButton: ButtonStub,
          Table: defineComponent({ setup: (_, { slots }) => () => h('table', slots.default?.()) }),
          NSpace: SlotStub,
          A: SlotStub,
          CCard: SlotStub,
          CInputText: InputStub,
          InputCopyable: ValueStub,
        },
      },
    });

    await wrapper.get('textarea').setValue('https://short.example/a');
    await wrapper.get('button').trigger('click');
    await flushPromises();

    const scroller = wrapper.get('table').element.parentElement;
    expect(scroller?.hasAttribute('overflow-x-auto')).toBe(true);
    expect(scroller?.hasAttribute('max-w-full')).toBe(true);
    wrapper.unmount();
  });
});
