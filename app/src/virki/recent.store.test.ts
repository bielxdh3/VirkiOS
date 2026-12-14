// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const mockTools = [
  ...Array.from({ length: 14 }, (_, i) => ({ path: `/t${i}`, name: `T${i}`, category: 'Dev' })),
  { path: 'a', name: 'A', category: 'Dev' },
  { path: 'b', name: 'B', category: 'Dev' },
  { path: '/tr', name: 'Nome traduzido', category: 'Dev' },
];

vi.mock('@/tools/tools.store', () => ({ useToolStore: () => ({ tools: mockTools }) }));

import { useRecentTools } from './recent.store';

describe('recent store', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('moves repeated visits to front without duplicates', () => {
    const s = useRecentTools();
    s.recordVisit('a');
    s.recordVisit('b');
    s.recordVisit('a');
    expect(s.recentPaths).toEqual(['a', 'b']);
  });

  it('persists synchronously', () => {
    const s = useRecentTools();
    s.recordVisit('/a');
    expect(JSON.parse(localStorage.getItem('virkiRecentTools') as string)[0]).toBe('/a');
  });

  it('keeps the eight most recently used paths', () => {
    const s = useRecentTools();
    for (let i = 0; i < 9; i++) {
      s.recordVisit(`/t${i}`);
    }
    expect(s.recentPaths).toHaveLength(8);
    expect(s.recentPaths[0]).toBe('/t8');
    expect(s.recentPaths.at(-1)).toBe('/t1');
  });

  it('clears only this browser’s recent tool list', () => {
    const s = useRecentTools();
    s.recordVisit('a');
    expect(s.clearRecent).toBeTypeOf('function');
    if (typeof s.clearRecent === 'function') {
      s.clearRecent();
    }
    expect(s.recentPaths).toEqual([]);
    expect(localStorage.getItem('virkiRecentTools')).toBe('[]');
  });

  it('drops unknown paths from recentTools', () => {
    const s = useRecentTools();
    s.recordVisit('a');
    s.recordVisit('/nope');
    expect(s.recentTools.map((t) => t.path)).toEqual(['a']);
  });

  it('maps recents through the tool store (translated name)', () => {
    const s = useRecentTools();
    s.recordVisit('/tr');
    expect(s.recentTools[0].name).toBe('Nome traduzido');
  });

  it('survives corrupt localStorage', () => {
    localStorage.setItem('virkiRecentTools', '{quebrado');
    const s = useRecentTools();
    expect(s.recentPaths).toEqual([]);
  });
});
