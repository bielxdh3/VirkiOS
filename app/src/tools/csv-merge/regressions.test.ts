import { describe, expect, it } from 'vitest';
import { mergeCsv } from './service';

const raw = async (file: File) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await file.arrayBuffer());
const f = (text: string | Uint8Array, name = 'a.csv') => new File([text as BlobPart], name);

describe('csv-merge regressions (found in review and in the browser)', () => {
  it('reads Windows-1252 files and writes the accents as UTF-8', async () => {
    const latin1 = Uint8Array.from('nome;n\nJosé;1', (c) => c.charCodeAt(0));
    const out = await mergeCsv([f(latin1), f('nome;n\nAna;3')], { header: true });
    expect(await raw(out)).toBe('﻿nome;n\r\nJosé;1\r\nAna;3\r\n');
  });

  it('keeps both columns that share a name', async () => {
    const out = await mergeCsv([f('id,id,x\n1,2,3')], { header: true });
    expect(await raw(out)).toBe('﻿id,id_2,x\r\n1,2,3\r\n');
  });

  it('matches repeated names column by column across files', async () => {
    const out = await mergeCsv([f('id,id\n1,2'), f('id,id\n3,4')], { header: true });
    expect(await raw(out)).toBe('﻿id,id_2\r\n1,2\r\n3,4\r\n');
  });

  it('keeps cells that sit past the end of the header', async () => {
    const out = await mergeCsv([f('a,b\n1,2,3')], { header: true });
    expect(await raw(out)).toBe('﻿a,b,\r\n1,2,3\r\n');
  });
});
