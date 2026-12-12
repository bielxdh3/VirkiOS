// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import type { postServerApi } from '../_server-api/server-api';
import UrlRedirectionChecker from './url-redirection-checker.vue';

vi.mock('../_server-api/server-api', () => ({
  postServerApi: vi.fn<typeof postServerApi>(),
  serverApiErrorMessage: () => 'API error',
}));

const INCLUDE_BODY_LABEL = 'Incluir pré-visualização do corpo';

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

// Renders the label the way Naive UI does: in its own fixed-size label box.
const FormItemStub = defineComponent({
  props: { label: { type: String, default: '' } },
  setup(props, { slots }) {
    return () => h('div', { class: 'n-form-item' }, [
      h('label', { class: 'n-form-item-label' }, props.label),
      h('div', { class: 'n-form-item-blank' }, slots.default?.()),
    ]);
  },
});

const SwitchStub = defineComponent({
  setup(_, { attrs }) {
    return () => h('div', { ...attrs, role: 'switch' });
  },
});

const InputStub = defineComponent({
  props: { value: { type: String, default: '' } },
  emits: ['update:value'],
  setup(props, { emit }) {
    return () => h('input', {
      value: props.value,
      onInput: (event: Event) => emit('update:value', (event.target as HTMLInputElement).value),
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

function mountChecker() {
  const i18n = createI18n({
    legacy: false,
    locale: 'pt',
    messages: {
      pt: {
        tools: {
          'url-redirection-checker': {
            texts: {
              'label-include-body-preview': INCLUDE_BODY_LABEL,
              'tag-inspect-redirect-chain': 'Inspecionar',
            },
          },
        },
      },
    },
    missingWarn: false,
    fallbackWarn: false,
  } as never);

  return mount(UrlRedirectionChecker, {
    global: {
      plugins: [i18n],
      stubs: {
        Form: SlotStub,
        FormItem: FormItemStub,
        Input: InputStub,
        Select: SlotStub,
        InputNumber: SlotStub,
        Space: SlotStub,
        Switch: SwitchStub,
        Button: ButtonStub,
        Alert: SlotStub,
        Table: TableStub,
        Tag: SlotStub,
        CAlert: SlotStub,
        CCard: SlotStub,
        InputCopyable: SlotStub,
        TextareaCopyable: SlotStub,
      },
    },
  });
}

describe('url-redirection-checker layout', () => {
  afterEach(() => vi.clearAllMocks());

  it('keeps the include-body label out of the fixed form label box so it can wrap next to the switch', () => {
    const wrapper = mountChecker();

    const formLabels = wrapper.findAll('.n-form-item-label').map((label) => label.text());
    expect(formLabels).not.toContain(INCLUDE_BODY_LABEL);

    const toggle = wrapper.get('[role="switch"]');
    const labelId = toggle.attributes('aria-labelledby');
    expect(labelId).toBeTruthy();
    const label = wrapper.get(`[id="${labelId}"]`);
    expect(label.text()).toBe(INCLUDE_BODY_LABEL);
    // Label and switch share a wrapping flex row, so a long label wraps instead of running under the switch.
    expect(label.element.parentElement).toBe(toggle.element.parentElement);
    expect(label.element.parentElement?.hasAttribute('flex-wrap')).toBe(true);
    wrapper.unmount();
  });
});
