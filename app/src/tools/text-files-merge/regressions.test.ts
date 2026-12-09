import { describe, expect, it } from 'vitest';
import { mergeTextFiles } from './service';

describe('text-files-merge regressions', () => {
  it('reads Windows-1252 text without replacement characters', async () => {
    const latin1 = Uint8Array.from([0x4A, 0x6F, 0x73, 0xE9]);
    const out = await mergeTextFiles([new File([latin1], 'a.txt'), new File(['ok'], 'b.txt')], { separator: 'newline' });
    expect(await out.text()).toBe('José\nok\n');
  });
});
