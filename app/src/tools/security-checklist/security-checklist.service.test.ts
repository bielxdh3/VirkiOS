import { describe, expect, it } from 'vitest';
import {
  type ChecklistCategory,
  countItems,
  dataLocaleFor,
  filterItems,
  toggleCheck,
  toggleIgnore,
} from './security-checklist.service';
import en from './data/en.json';
import ptBR from './data/pt-BR.json';

const item = (slug: string, priority: 'Basic' | 'Essential' = 'Basic') => ({ slug, point: slug, details: '', priority });
const categories: ChecklistCategory[] = [
  { slug: 'a', title: 'A', description: '', intro: '', checklist: [item('a1'), item('a2', 'Essential'), item('a3')] },
  { slug: 'b', title: 'B', description: '', intro: '', checklist: [item('b1')] },
];

describe('security-checklist', () => {
  describe('toggleCheck / toggleIgnore', () => {
    it('checks and unchecks an item without mutating the input', () => {
      const start = {};
      const checked = toggleCheck(start, 'a1');
      expect(checked).toEqual({ a1: 'checked' });
      expect(start).toEqual({});
      expect(toggleCheck(checked, 'a1')).toEqual({});
    });

    it('does not check an ignored item', () => {
      expect(toggleCheck({ a1: 'ignored' }, 'a1')).toEqual({ a1: 'ignored' });
    });

    it('ignoring clears the checked mark, and ignoring again restores the item', () => {
      const ignored = toggleIgnore({ a1: 'checked' }, 'a1');
      expect(ignored).toEqual({ a1: 'ignored' });
      expect(toggleIgnore(ignored, 'a1')).toEqual({});
    });
  });

  describe('countItems', () => {
    const progress = { a1: 'checked', a2: 'ignored', b1: 'checked' } as const;

    it('counts per category, overall and per priority', () => {
      expect(countItems(categories, progress, { action: 'total', category: 'a' })).toBe(3);
      expect(countItems(categories, progress, { action: 'checked', category: 'all' })).toBe(2);
      expect(countItems(categories, progress, { action: 'ignored', category: 'all' })).toBe(1);
      expect(countItems(categories, progress, { action: 'total', category: 'all', priority: 'Essential' })).toBe(1);
    });

    it('percentage ignores ignored items and is 100 when everything is ignored', () => {
      expect(countItems(categories, progress, { action: 'percentage', category: 'a' })).toBe(50); // 1 de (3 - 1)
      expect(countItems(categories, { a2: 'ignored' }, { action: 'percentage', category: 'a', priority: 'Essential' })).toBe(
        100,
      );
    });
  });

  it('filters items by status', () => {
    const items = categories[0].checklist;
    const progress = { a1: 'checked', a2: 'ignored' } as const;
    expect(filterItems(items, progress, 'all')).toHaveLength(3);
    expect(filterItems(items, progress, 'checked').map((i) => i.slug)).toEqual(['a1']);
    expect(filterItems(items, progress, 'ignored').map((i) => i.slug)).toEqual(['a2']);
    expect(filterItems(items, progress, 'unchecked').map((i) => i.slug)).toEqual(['a3']);
  });

  it('maps the portal locale to a dataset language', () => {
    expect(dataLocaleFor('pt')).toBe('pt-BR');
    expect(dataLocaleFor('pt-BR')).toBe('pt-BR');
    expect(dataLocaleFor('en')).toBe('en');
    expect(dataLocaleFor('zh')).toBe('en');
  });

  describe('bundled data (MyIP)', () => {
    it('has 12 categories and 258 items with unique slugs, same in en and pt-BR', () => {
      for (const data of [en, ptBR] as ChecklistCategory[][]) {
        expect(data).toHaveLength(12);
        const slugs = data.flatMap((c) => c.checklist.map((i) => i.slug));
        expect(slugs).toHaveLength(258);
        expect(new Set(slugs).size).toBe(258);
      }
      const slugsOf = (data: ChecklistCategory[]) => data.flatMap((c) => c.checklist.map((i) => i.slug));
      expect(slugsOf(ptBR as ChecklistCategory[])).toEqual(slugsOf(en as ChecklistCategory[]));
    });
  });
});
