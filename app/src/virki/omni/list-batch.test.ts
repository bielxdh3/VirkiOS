import { describe, expect, it } from 'vitest';
import { tools } from '@/tools';
import { vkToolConfigs } from '../kit/define-vk-tool';
import { optionDefaults } from '../templates/option-defaults';
import { OMNI_MIGRATED } from './migrated';

// Batch "list" of Leva 2 (Task 5).
const BATCH = {
  '/omni/list/duplicate': '/list-duplicates',
  '/omni/list/find-most-popular': '/list-most-popular',
  '/omni/list/chunk': '/list-chunk',
  '/omni/list/rotate': '/list-rotate',
  '/omni/list/shuffle': '/list-shuffle',
  '/omni/list/truncate': '/list-truncate',
  '/omni/list/unwrap': '/list-unwrap',
  '/omni/list/wrap': '/list-wrap',
};

describe('list tools that came from OmniTools', () => {
  it('replaced their sub-app entries', () => {
    expect(OMNI_MIGRATED).toMatchObject(BATCH);
    expect(tools.map((tool) => tool.path)).toEqual(expect.arrayContaining(Object.values(BATCH)));
    expect(tools.map((tool) => tool.path).filter((path) => path in BATCH)).toEqual([]);
  });

  it.each(Object.values(BATCH))('%s gives an empty result, not an error, for blank text', async (path) => {
    const config = vkToolConfigs().find((c) => `/${c.id}` === path)!;
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    for (const text of ['', '   ']) {
      expect(await config.run({ id: 'texto', text }, optionDefaults(config), ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});

// Review of Task 5, fix round 1.
const run = async (id: string, text: string, change: Record<string, unknown> = {}) => {
  const config = vkToolConfigs().find((c) => c.id === id)!;
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  return config.run({ id: 'texto', text }, { ...optionDefaults(config), ...change }, ctx);
};
const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

describe('list tools and typed escapes', () => {
  // Each tool with the separator it splits on by default.
  it.each([
    ['list-duplicates', ' '],
    ['list-most-popular', ','],
    ['list-chunk', ','],
    ['list-rotate', ','],
    ['list-shuffle', ','],
    ['list-truncate', ','],
    ['list-unwrap', '\n'],
    ['list-wrap', ','],
  ])('%s leaves backslashes in the pasted items alone', async (id, separator) => {
    const items = [String.raw`C:\temp`, String.raw`C:\novo`, String.raw`diz \"oi\"`];
    const result = await run(id, items.join(separator));
    expect(result.status).toBe('ok');
    for (const item of items.flatMap((i) => i.split(separator))) {
      expect(result).toHaveProperty('text', expect.stringContaining(item));
    }
  });

  it('chunk reads typed escapes in every output option', async () => {
    const change = {
      itemSeparator: String.raw`\t`,
      groupSeparator: String.raw`\n\n`,
      leftWrap: String.raw`\"`,
      rightWrap: String.raw`\"`,
      padNonFullGroup: true,
      paddingChar: String.raw`\t`,
    };
    expect(await run('list-chunk', 'a,b,c', change)).toEqual(ok('"a\tb"\n\n"c\t\t"'));
  });

  it('wrap reads typed escapes in what goes around each item', async () => {
    expect(await run('list-wrap', 'a,b', { left: String.raw`\t`, right: String.raw`\"`, joinSeparator: String.raw`\n` })).toEqual(ok('\ta"\n\tb"'));
  });

  it.each([
    ['list-duplicates', { reverse: true, joinSeparator: ',' }, 'a,b,b,a'],
    ['list-most-popular', {}, 'a: 1\nb: 1'],
    ['list-chunk', { leftWrap: '', rightWrap: '' }, 'a,b'],
    ['list-rotate', {}, 'b,a'],
    ['list-truncate', { length: 1 }, 'a'],
    ['list-unwrap', { joinSeparator: ',' }, 'a,b'],
    ['list-wrap', {}, '"a","b"'],
  ])('%s splits by line when a line break escape is typed as separator', async (id, change, expected) => {
    expect(await run(id, 'a\nb', { splitSeparator: String.raw`\n`, ...change })).toEqual(ok(expected));
  });

  it('shuffle splits by line when a line break escape is typed as separator', async () => {
    const result = await run('list-shuffle', 'a\nb', { splitSeparator: String.raw`\n` });
    expect(['a,b', 'b,a']).toContain('text' in result ? result.text : undefined);
  });
});

describe('list tools with unusual numbers', () => {
  it('truncate keeps the whole list when asked for more last items than it has', async () => {
    expect(await run('list-truncate', 'a,b,c', { end: false, length: 5 })).toEqual(ok('a,b,c'));
  });

  it('most popular keeps its order when an item is a number', async () => {
    expect(await run('list-most-popular', 'x,x,x,10', { sortingMethod: 'count' })).toEqual(ok('x: 3\n10: 1'));
    expect(await run('list-most-popular', 'b,10,a', { sortingMethod: 'alphabetic' })).toEqual(ok('10: 1\na: 1\nb: 1'));
    expect(await run('list-most-popular', 'a,2', { sortingMethod: 'alphabetic', displayFormat: 'total' })).toEqual(ok('2: 1 (1 / 2)\na: 1 (1 / 2)'));
  });

  it.each([
    ['a b', 10_000_000_000],
    ['x'.repeat(1000), 60_000],
  ])('duplicate says a result that big is too much (%#)', async (text, copy) => {
    const result = await run('list-duplicates', text, { copy });
    // Only the status first, so a failure does not print megabytes of text.
    expect(result.status).toBe('error');
    expect(result).toMatchObject({ error: { code: 'too-big' } });
  });
});

describe('list most popular toggles', () => {
  it.each([
    ['deleteEmptyItems', 'a,,a', 'a: 2'],
    ['trimItems', 'a, a', 'a: 2'],
    ['ignoreItemCase', 'a,A', 'a: 2'],
  ])('%s reaches the service', async (key, text, expected) => {
    expect(await run('list-most-popular', text, { [key]: true })).toEqual(ok(expected));
  });
});
