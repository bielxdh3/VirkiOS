// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/group/group.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';

import { chunkList, type SplitOperatorType } from './service';

describe('chunkList', () => {
  it('splits by symbol, groups, pads, and formats correctly', () => {
    const input = 'a,b,c,d,e,f,g,h,i,j';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ',';
    const groupNumber = 3;
    const itemSeparator = '-';
    const leftWrap = '[';
    const rightWrap = ']';
    const groupSeparator = ' | ';
    const deleteEmptyItems = false;
    const padNonFullGroup = true;
    const paddingChar = 'x';

    const expectedOutput = '[a-b-c] | [d-e-f] | [g-h-i] | [j-x-x]';

    const result = chunkList(
      splitOperatorType,
      splitSeparator,
      input,
      groupNumber,
      itemSeparator,
      leftWrap,
      rightWrap,
      groupSeparator,
      deleteEmptyItems,
      padNonFullGroup,
      paddingChar
    );

    expect(result).toBe(expectedOutput);
  });

  it('handles regex split, no padding, and formats correctly', () => {
    const input = 'a1b2c3d4e5f6g7h8i9j';
    const splitOperatorType: SplitOperatorType = 'regex';
    const splitSeparator = '\\d';
    const groupNumber = 4;
    const itemSeparator = ',';
    const leftWrap = '(';
    const rightWrap = ')';
    const groupSeparator = ' / ';
    const deleteEmptyItems = true;
    const padNonFullGroup = false;

    const expectedOutput = '(a,b,c,d) / (e,f,g,h) / (i,j)';

    const result = chunkList(
      splitOperatorType,
      splitSeparator,
      input,
      groupNumber,
      itemSeparator,
      leftWrap,
      rightWrap,
      groupSeparator,
      deleteEmptyItems,
      padNonFullGroup
    );

    expect(result).toBe(expectedOutput);
  });

  it('handles empty items removal and padd the last group with a z', () => {
    const input = 'a,,b,,c,,d,,e,,';
    const splitOperatorType: SplitOperatorType = 'symbol';
    const splitSeparator = ',';
    const groupNumber = 2;
    const itemSeparator = ':';
    const leftWrap = '<';
    const rightWrap = '>';
    const groupSeparator = ' & ';
    const deleteEmptyItems = true;
    const padNonFullGroup = true;
    const paddingChar = 'z';

    const expectedOutput = '<a:b> & <c:d> & <e:z>';

    const result = chunkList(
      splitOperatorType,
      splitSeparator,
      input,
      groupNumber,
      itemSeparator,
      leftWrap,
      rightWrap,
      groupSeparator,
      deleteEmptyItems,
      padNonFullGroup,
      paddingChar
    );

    expect(result).toBe(expectedOutput);
  });
});

describe('list-chunk tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'list-chunk')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const run = async (text: string, change: Record<string, unknown> = {}) => {
    const c = await config();
    const defaults = Object.fromEntries(c.options.map((o) => [o.key, o.default]));
    return c.run({ id: 'texto', text }, { ...defaults, ...change }, ctx);
  };
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });
  const failed = (code: string) => expect.objectContaining({ status: 'error', error: expect.objectContaining({ code }) });

  it('uses the text template with the original options and defaults', async () => {
    const { template, options } = await config();
    expect(template).toBe('texto');
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['splitOperatorType', 'segmented', 'symbol'],
      ['splitSeparator', 'text', ','],
      ['groupNumber', 'number', 2],
      ['itemSeparator', 'text', ','],
      ['groupSeparator', 'text', '\\n'],
      ['leftWrap', 'text', '['],
      ['rightWrap', 'text', ']'],
      ['deleteEmptyItems', 'toggle', true],
      ['padNonFullGroup', 'toggle', false],
      ['paddingChar', 'text', '...'],
    ]);
  });

  it('run groups with the defaults, one group per line', async () => {
    expect(await run('a,b,c')).toEqual(ok('[a,b]\n[c]'));
  });

  it('run takes an empty group size as 1', async () => {
    expect(await run('a,b', { groupNumber: null })).toEqual(ok('[a]\n[b]'));
  });

  it('run gives nothing, not an error, when padding a list with no items', async () => {
    expect(await run(',,', { padNonFullGroup: true })).toEqual(ok(''));
  });

  it('run explains a broken regular expression', async () => {
    expect(await run('a,b', { splitOperatorType: 'regex', splitSeparator: '*' })).toEqual(failed('bad-regex'));
  });
});
