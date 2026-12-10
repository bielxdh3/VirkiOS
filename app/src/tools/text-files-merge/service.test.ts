import { describe, expect, it } from 'vitest';
import { mergeTextFiles } from './service';

const f = (text: string, name: string) => new File([text], name);

describe('mergeTextFiles', () => {
  const files = [f('﻿primeiro\n', 'a.txt'), f('segundo', 'b.txt')];

  it('puts each file on its own line', async () => {
    expect(await (await mergeTextFiles(files, { separator: 'newline' })).text()).toBe('primeiro\nsegundo\n');
  });

  it('can leave a blank line between files', async () => {
    expect(await (await mergeTextFiles(files, { separator: 'blank' })).text()).toBe('primeiro\n\nsegundo\n');
  });

  it('can write the file name above each part', async () => {
    expect(await (await mergeTextFiles(files, { separator: 'name' })).text()).toBe('=== a.txt ===\nprimeiro\n\n=== b.txt ===\nsegundo\n');
  });

  it('can glue them with nothing in between', async () => {
    const out = await mergeTextFiles([f('ab', 'a.txt'), f('cd', 'b.txt')], { separator: 'none' });
    expect(await out.text()).toBe('abcd');
    expect(out.name).toBe('a-merged.txt');
  });
});
