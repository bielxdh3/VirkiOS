// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import Vue3Katex from 'vue3-katex';

// Only the OCR model is faked: `katex-element` is the real one, as registered in main.ts.
vi.mock('@huggingface/transformers', () => ({
  pipeline: async () => async () => [{ generated_text: '$$E = mc^2$$' }],
}));
vi.mock('@/utils/transformers-env', () => ({}));
vi.mock('vue-i18n', async orig => ({ ...(await orig<object>()), useI18n: () => ({ t: (k: string) => k }) }));

import MathOcr from './math-ocr.vue';

function render() {
  return mount(MathOcr, {
    global: {
      plugins: [Vue3Katex],
      stubs: { 'c-alert': true, 'c-file-upload': true, 'TextareaCopyable': true, 'n-divider': true, 'n-spin': true },
    },
  });
}

describe('math-ocr', () => {
  it('renders before any image is uploaded', async () => {
    const wrapper = render();
    await flushPromises();

    expect(wrapper.find('h3').exists()).toBe(true);
  });

  it('renders the recognized formula with KaTeX, without the $$ delimiters', async () => {
    const wrapper = render();
    await flushPromises();

    wrapper.findComponent({ name: 'c-file-upload' }).vm.$emit('file-upload', new File(['x'], 'formula.png'));

    await vi.waitFor(() => expect(wrapper.find('.katex annotation').text()).toBe('E = mc^2'));
  });
});
