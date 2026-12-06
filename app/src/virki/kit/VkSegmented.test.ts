// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { type VueWrapper, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import VkSegmented from './VkSegmented.vue';

const options = [
  { value: 'a', label: 'Leve' },
  { value: 'b', label: 'Médio' },
  { value: 'c', label: 'Forte' },
];

// jsdom has no layout: fake one where every segment is as wide as the text size (px), so changing --vk-fs moves the pill.
const unit = () => Number.parseFloat(document.documentElement.style.getPropertyValue('--vk-fs') || '14') * 6;
const index = (el: HTMLElement) => [...(el.parentElement?.querySelectorAll('[role="radio"]') ?? [])].indexOf(el);
Object.defineProperty(HTMLElement.prototype, 'offsetLeft', { configurable: true, get() { return index(this) * unit(); } });
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return unit(); } });

let w: VueWrapper;
const mountIt = (modelValue = 'a') =>
  mount(VkSegmented, { props: { modelValue, options, label: 'Nível', 'onUpdate:modelValue': (v: string) => w?.setProps({ modelValue: v }) }, attachTo: document.body });

afterEach(() => {
  w?.unmount();
  document.documentElement.removeAttribute('style');
});

describe('VkSegmented', () => {
  it('is a radiogroup with aria-checked on the selected option', () => {
    w = mountIt('b');
    expect(w.find('[role="radiogroup"]').exists()).toBe(true);
    const radios = w.findAll('[role="radio"]');
    expect(radios.map((r) => r.attributes('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(radios.map((r) => r.attributes('tabindex'))).toEqual(['-1', '0', '-1']);
  });

  it('emits update:modelValue on click', async () => {
    w = mountIt('a');
    await w.findAll('[role="radio"]')[2].trigger('click');
    expect(w.emitted('update:modelValue')?.[0]).toEqual(['c']);
  });

  it('arrows change the option (and wrap around)', async () => {
    w = mountIt('a');
    await w.findAll('[role="radio"]')[0].trigger('keydown', { key: 'ArrowRight' });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['b']);
    await w.findAll('[role="radio"]')[1].trigger('keydown', { key: 'ArrowRight' });
    await w.findAll('[role="radio"]')[2].trigger('keydown', { key: 'ArrowRight' });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['a']);
    await w.findAll('[role="radio"]')[0].trigger('keydown', { key: 'ArrowLeft' });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['c']);
  });

  it('names the group and keeps a tab stop when the value matches no option', () => {
    w = mountIt('zzz');
    expect(w.find('[role="radiogroup"]').attributes('aria-label')).toBe('Nível');
    expect(w.findAll('[role="radio"]').map((r) => r.attributes('tabindex'))).toEqual(['0', '-1', '-1']);
  });

  it('Home and End jump to the first and last option', async () => {
    w = mountIt('b');
    await w.findAll('[role="radio"]')[1].trigger('keydown', { key: 'End' });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['c']);
    await w.findAll('[role="radio"]')[2].trigger('keydown', { key: 'Home' });
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual(['a']);
  });

  it('places the pill without a slide on mount, and animates later moves', async () => {
    w = mountIt('c');
    await nextTick();
    expect(w.classes()).not.toContain('animate');
    expect((w.get('.vk-seg-pill').element as HTMLElement).style.left).toBe('168px');
    await new Promise((r) => setTimeout(r, 10));
    expect(w.classes()).toContain('animate');
  });

  it('moves the pill to the selected option and follows a text size change', async () => {
    document.documentElement.style.setProperty('--vk-fs', '14px');
    w = mountIt('b');
    await nextTick();
    const pill = () => w.get('.vk-seg-pill').element as HTMLElement;
    expect(pill().style.left).toBe('84px');
    expect(pill().style.width).toBe('84px');

    await w.findAll('[role="radio"]')[2].trigger('click');
    await nextTick();
    expect(pill().style.left).toBe('168px');

    document.documentElement.style.setProperty('--vk-fs', '15.5px');
    await new Promise((r) => setTimeout(r, 20));
    await nextTick();
    expect(pill().style.left).toBe('186px');
    expect(pill().style.width).toBe('93px');
  });
});
