import { describe, expect, it } from 'vitest';
import { mergeCsv } from './service';

const f = (text: string, name = 'a.csv') => new File([text], name);
// Blob.text() drops a leading BOM, so decode the bytes with the BOM kept to see what the file really holds.
const raw = async (file: File) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await file.arrayBuffer());

describe('mergeCsv', () => {
  it('joins tables by column name, even when the order or the columns differ', async () => {
    const out = await mergeCsv([f('nome;email\nAna;a@x', 'jan.csv'), f('email;nome;cidade\nb@x;Bia;Recife', 'fev.csv')], { header: true });
    expect(out.name).toBe('jan-merged.csv');
    expect(await raw(out)).toBe('﻿nome;email;cidade\r\nAna;a@x;\r\nBia;b@x;Recife\r\n');
  });

  it('reads each file with its own separator and keeps quoted fields', async () => {
    const out = await mergeCsv([f('n,obs\nAna,"oi, tudo"'), f('n;obs\nBia;"linha\nnova"')], { header: true });
    expect(await raw(out)).toBe('﻿n,obs\r\nAna,"oi, tudo"\r\nBia,"linha\nnova"\r\n');
  });

  it('just stacks the rows when the files have no header', async () => {
    const out = await mergeCsv([f('1,2\n3,4'), f('5,6')], { header: false });
    expect(await raw(out)).toBe('﻿1,2\r\n3,4\r\n5,6\r\n');
  });

  it('refuses when every file is empty', async () => {
    await expect(mergeCsv([f(''), f('  ')], { header: true })).rejects.toThrow('empty');
  });
});
