// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import CSelect from '@/ui/c-select/c-select.vue';

const { readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');
const srcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Only fades a text label: nothing to click or focus.
const WITHOUT_CONTROLS = ['tools/coin-flipper/coin-flipper.vue'];

describe('content fading out is inert', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('every Transition and TransitionGroup makes its leaving content inert', () => {
    const files = (readdirSync(srcRoot, { recursive: true }) as string[])
      .map(file => file.replace(/\\/g, '/'))
      .filter(file => file.endsWith('.vue') && !WITHOUT_CONTROLS.includes(file));
    const tags = files.flatMap(file =>
      (readFileSync(resolve(srcRoot, file), 'utf8').match(/<(?:transition|transition-?group)(?=[\s>])(?:"[^"]*"|[^">])*>/gi) ?? [])
        .map(tag => ({ file, tag })),
    );

    expect(tags.length).toBeGreaterThanOrEqual(7);
    expect(tags.filter(({ tag }) => !tag.includes('@before-leave="makeInert"'))).toEqual([]);
  });

  it('makes a closing select dropdown inert and usable again when reopened', async () => {
    // Frames frozen: the dropdown stays in its leave state for the assertion.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const wrapper = mount(CSelect, { props: { options: ['a', 'b'] }, global: { plugins: [createPinia()], stubs: { transition: false } } });
    const trigger = wrapper.find('.c-select-input');
    const dropdown = () => wrapper.find('.c-select-dropdown').element;

    await trigger.trigger('click');
    expect(dropdown().hasAttribute('inert')).toBe(false);
    await trigger.trigger('click');
    expect(dropdown().hasAttribute('inert')).toBe(true);
    await trigger.trigger('click');
    expect(dropdown().hasAttribute('inert')).toBe(false);
    wrapper.unmount();
  });
});
