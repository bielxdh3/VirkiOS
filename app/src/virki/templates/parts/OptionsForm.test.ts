// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import OptionField from './OptionField.vue';
import OptionsForm from './OptionsForm.vue';
import { setup } from './test-utils';
import type { VkOption } from '../../kit/define-vk-tool';

const messages = {
  pt: {
    tools: {
      'vk-demo': {
        options: {
          nivel: { label: 'Nível', hints: { leve: 'Reduz pouco.', forte: 'Perde qualidade.' } },
          limite: { label: 'Tamanho máximo', hint: 'Deixa em branco para sem limite.' },
          cinza: { label: 'Tons de cinza' },
        },
      },
    },
  },
};

const options: VkOption[] = [
  { kind: 'segmented', key: 'nivel', values: ['leve', 'forte'], warnWhen: (v: never) => (v as string) === 'forte' },
  { kind: 'text', key: 'limite' },
  { kind: 'checkbox', key: 'cinza' },
];

const mountIt = (modelValue: Record<string, unknown>) =>
  mount(OptionsForm, {
    props: { toolId: 'vk-demo', options, modelValue },
    attachTo: document.body,
    global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages } as never)] },
  });

beforeEach(() => {
  setup();
  vi.stubGlobal('requestAnimationFrame', () => 0);
});

describe('OptionsForm', () => {
  it('the new hint is in the DOM right after the value changes, with a real Transition and rAF stopped', async () => {
    const w = mount(OptionsForm, {
      props: { toolId: 'vk-demo', options, modelValue: { nivel: 'leve' } },
      attachTo: document.body,
      global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages } as never)], stubs: { transition: false, 'transition-group': false } },
    });
    await w.setProps({ modelValue: { nivel: 'forte' } });
    await nextTick();
    const hints = w.findAll('[data-kind="segmented"] .vk-hint-text').map((h) => h.text());
    expect(hints).toEqual(['Perde qualidade.']);
    w.unmount();
  });

  it('shows the hint of the current value and swaps only the text when the value changes', async () => {
    const w = mountIt({ nivel: 'leve' });
    expect(w.get('[data-kind="segmented"] .vk-hint').text()).toBe('Reduz pouco.');
    await w.setProps({ modelValue: { nivel: 'forte' } });
    await nextTick();
    expect(w.get('[data-kind="segmented"] .vk-hint').text()).toContain('Perde qualidade.');
    w.unmount();
  });

  it('marks the hint orange (warn) only when warnWhen says so', async () => {
    const w = mountIt({ nivel: 'leve' });
    expect(w.get('[data-kind="segmented"] .vk-hint').classes()).not.toContain('vk-hint-warn');
    await w.setProps({ modelValue: { nivel: 'forte' } });
    expect(w.get('[data-kind="segmented"] .vk-hint').classes()).toContain('vk-hint-warn');
    w.unmount();
  });

  it('shows a single hint for options without per-value hints and none when there is no text', () => {
    const w = mountIt({});
    expect(w.get('[data-kind="text"] .vk-hint').text()).toBe('Deixa em branco para sem limite.');
    expect(w.find('[data-kind="checkbox"] .vk-hint').exists()).toBe(false);
    w.unmount();
  });

  it('emits the whole value object with the changed key (segmented)', async () => {
    const w = mountIt({ nivel: 'leve', limite: '5' });
    await w.findAll('[role="radio"]')[1].trigger('click');
    expect(w.emitted('update:modelValue')?.[0]).toEqual([{ nivel: 'forte', limite: '5' }]);
    w.unmount();
  });
});

describe('OptionsForm: an option that resets others', () => {
  it('writes its own value and the ones it resets, in one update', async () => {
    const linked: VkOption[] = [
      { kind: 'checkbox', key: 'cinza', sets: (on: never) => ({ limite: (on as boolean) ? '10' : '20' }) },
      { kind: 'text', key: 'limite' },
    ];
    const w = mount(OptionsForm, {
      props: { toolId: 'vk-demo', options: linked, modelValue: { cinza: false, limite: '5' } },
      global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages } as never)] },
    });

    w.findComponent(OptionField).vm.$emit('update:modelValue', true);

    expect(w.emitted('update:modelValue')).toEqual([[{ cinza: true, limite: '10' }]]);
  });
});

describe('OptionsForm: choosing the value already chosen', () => {
  it('does not rewrite the other options (a click on the checked segment)', async () => {
    const linked: VkOption[] = [
      { kind: 'segmented', key: 'nivel', values: ['leve', 'forte'], sets: () => ({ limite: '10' }) },
      { kind: 'text', key: 'limite' },
    ];
    const w = mount(OptionsForm, {
      props: { toolId: 'vk-demo', options: linked, modelValue: { nivel: 'leve', limite: '5' } },
      global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages } as never)] },
    });

    await w.findAll('[role="radio"]')[0].trigger('click');

    expect(w.emitted('update:modelValue')).toEqual([[{ nivel: 'leve', limite: '5' }]]);
  });
});
