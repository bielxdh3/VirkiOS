// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import type { VkOption } from '../../kit/define-vk-tool';
import OptionField from './OptionField.vue';
import { setup } from './test-utils';

const messages = {
  pt: { tools: { x: { options: { k: { label: 'Rótulo do campo', values: { a: 'A', b: 'B' } } } } } },
};

const kinds: [string, VkOption, unknown][] = [
  ['text', { kind: 'text', key: 'k' }, 'oi'],
  ['textarea', { kind: 'textarea', key: 'k' }, 'oi'],
  ['password', { kind: 'password', key: 'k' }, 'oi'],
  ['pageRange', { kind: 'pageRange', key: 'k' }, '1-2'],
  ['timeRange', { kind: 'timeRange', key: 'k' }, '0:10'],
  ['rows', { kind: 'rows', key: 'k' }, '1'],
  ['number', { kind: 'number', key: 'k' }, 3],
  ['select', { kind: 'select', key: 'k', values: ['a', 'b'] }, 'a'],
  ['range', { kind: 'range', key: 'k', min: 0, max: 10 }, 4],
  ['color', { kind: 'color', key: 'k' }, '#ff0000'],
  ['datetime', { kind: 'datetime', key: 'k' }, null],
  ['toggle', { kind: 'toggle', key: 'k' }, true],
];

const mountField = (option: VkOption, modelValue: unknown) =>
  mount(OptionField, { props: { toolId: 'x', option, modelValue }, attachTo: document.body, global: { plugins: [createI18n({ legacy: false, locale: 'pt', messages } as never)] } });

// What a keyboard user can land on inside the field (the hidden file input and the segmented radios are not part of this).
const focusables = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>('input:not([type="hidden"]):not([type="file"]), textarea, [role="slider"], [tabindex]:not([tabindex="-1"])')];

const named = (el: HTMLElement, root: Element) => {
  const by = el.getAttribute('aria-labelledby');
  return Boolean(el.getAttribute('aria-label')) || Boolean(by && by.split(' ').every((id) => root.ownerDocument.getElementById(id)?.textContent?.trim()));
};

beforeEach(setup);

describe('OptionField: every focusable control has an accessible name', () => {
  it.each(kinds)('%s', async (_name, option, value) => {
    const w = mountField(option, value);
    await nextTick();
    await nextTick();
    const found = focusables(w.element);
    expect(found.length).toBeGreaterThan(0);
    for (const el of found) {
      expect(named(el, w.element), `${el.tagName}.${el.className} has no name`).toBe(true);
    }
    // and the name is the label of the field
    expect(w.text()).toContain('Rótulo do campo');
    w.unmount();
  });
});

describe('OptionField: second file', () => {
  it('filters the file chooser by the option\'s accept', () => {
    const w = mountField({ kind: 'secondFile', key: 'k', accept: 'audio/*' }, '');
    expect(w.get('input[type="file"]').attributes('accept')).toBe('audio/*');
  });
});

describe('OptionField: an emptied number field', () => {
  it('shows no English default placeholder', async () => {
    const w = mountField({ kind: 'number', key: 'k' }, null);
    await nextTick();
    expect(w.get('input').attributes('placeholder')).toBe('');
    w.unmount();
  });
});

describe('OptionField: an emptied control shows no English placeholder', () => {
  it.each(kinds.filter(([name]) => ['text', 'textarea', 'password', 'pageRange', 'timeRange', 'rows', 'number', 'datetime'].includes(name)))('%s', async (_name, option) => {
    const w = mountField(option, null);
    await nextTick();
    expect(w.text()).not.toMatch(/please|select/i);
    for (const el of w.element.querySelectorAll('input, textarea')) {
      expect(el.getAttribute('placeholder') ?? '').not.toMatch(/please|select/i);
    }
    w.unmount();
  });
});

describe('OptionField: a number typed with a decimal comma', () => {
  it('is read as a decimal, as the Portuguese hints write it', async () => {
    const w = mountField({ kind: 'number', key: 'k', min: 0.1 }, 2);
    const input = w.get('input');
    await input.trigger('focus');
    await input.setValue('0,5');
    await input.trigger('blur');
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([0.5]);
    w.unmount();
  });
});

describe('OptionField: slider keyboard', () => {
  it.each([['Home', 10], ['End', 90]])('%s jumps to the limit', async (key, value) => {
    const w = mountField({ kind: 'range', key: 'k', min: 10, max: 90 }, 40);
    await w.get('[role="slider"]').trigger('keydown', { key });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([value]);
    w.unmount();
  });
});
