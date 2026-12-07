// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import SortableList from './SortableList.vue';
import source from './SortableList.vue?raw';
import { i18nPlugin, setup } from './test-utils';

const items = [{ id: 'a', label: 'a.pdf' }, { id: 'b', label: 'b.pdf' }, { id: 'c', label: 'c.pdf' }];
let current = items;
const mountIt = () => {
  current = items;
  const w = mount(SortableList, {
    props: { items, 'onUpdate:items': (v: typeof items) => { current = v; void w.setProps({ items: v }); } },
    attachTo: document.body,
    global: { plugins: [i18nPlugin()] },
  });
  return w;
};
const ids = () => current.map((i) => i.id);
const row = (w: ReturnType<typeof mountIt>, id: string) => w.get(`[data-item-id="${id}"]`);

beforeEach(setup);

describe('SortableList', () => {
  it('moves an item down and up with the buttons, and announces the new position', async () => {
    const w = mountIt();
    await row(w, 'a').get('[data-test="down"]').trigger('click');
    expect(ids()).toEqual(['b', 'a', 'c']);
    expect(w.get('[aria-live="polite"]').text()).toContain('a.pdf');
    expect(w.get('[aria-live="polite"]').text()).toContain('2 de 3');
    await row(w, 'a').get('[data-test="up"]').trigger('click');
    expect(ids()).toEqual(['a', 'b', 'c']);
    w.unmount();
  });

  it('the first item cannot go up and the last cannot go down', () => {
    const w = mountIt();
    expect(row(w, 'a').get('[data-test="up"]').attributes('disabled')).toBeDefined();
    expect(row(w, 'c').get('[data-test="down"]').attributes('disabled')).toBeDefined();
    w.unmount();
  });

  it('Alt+ArrowDown on the handle moves with the keyboard and keeps focus on the moved item', async () => {
    const w = mountIt();
    const handle = row(w, 'a').get('[data-test="handle"]');
    await handle.trigger('keydown', { key: 'ArrowDown', altKey: true });
    expect(ids()).toEqual(['b', 'a', 'c']);
    await new Promise((r) => setTimeout(r, 0));
    expect(document.activeElement).toBe(row(w, 'a').get('[data-test="handle"]').element);
    w.unmount();
  });

  it('dragging one row onto another reorders', async () => {
    const w = mountIt();
    await row(w, 'c').trigger('dragstart', { dataTransfer: { setData() {}, effectAllowed: '' } });
    await row(w, 'a').trigger('dragover');
    await row(w, 'a').trigger('drop');
    expect(ids()).toEqual(['c', 'a', 'b']);
    w.unmount();
  });

  it('every row has a 44px-capable remove through the slot', () => {
    const w = mount(SortableList, { props: { items }, slots: { actions: '<button data-test="slot">x</button>' }, global: { plugins: [i18nPlugin()] } });
    expect(w.findAll('[data-test="slot"]')).toHaveLength(3);
    w.unmount();
  });
});

describe('SortableList on a phone', () => {
  it('puts the buttons under the name, so the name is not squeezed to a few letters', () => {
    const phone = source.split('@media (max-width: 640px)')[1] ?? '';
    expect(phone).toMatch(/\.vk-sort-acts\s*\{[^}]*grid-column:\s*2/);
    expect(phone).toMatch(/\.vk-sort-row\s*\{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\);/);
  });
});
