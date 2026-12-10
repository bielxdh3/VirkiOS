import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { splitCsv } from './service';

const csv = (rows: number) => ['id;nome', ...Array.from({ length: rows }, (_, i) => `${i + 1};"pessoa\n${i + 1}"`)].join('\r\n');

describe('splitCsv', () => {
  it('cuts the table into parts with the header repeated, zipped', async () => {
    const out = await splitCsv(new File([csv(5)], 'clientes.csv'), { rows: 2, header: true });
    expect(out).not.toBe('same');
    const file = out as File;
    expect(file.name).toBe('clientes-parts.zip');
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()));
    expect(Object.keys(parts)).toEqual(['clientes-1.csv', 'clientes-2.csv', 'clientes-3.csv']);
    expect(strFromU8(parts['clientes-3.csv'])).toBe('id;nome\r\n5;"pessoa\n5"\r\n');
    expect(strFromU8(parts['clientes-1.csv']).split('\r\n')[0]).toBe('id;nome');
  });

  it('does not repeat a header when the file has none', async () => {
    const out = (await splitCsv(new File(['a\nb\nc'], 'x.csv'), { rows: 2, header: false })) as File;
    const parts = unzipSync(new Uint8Array(await out.arrayBuffer()));
    expect(strFromU8(parts['x-1.csv'])).toBe('a\r\nb\r\n');
    expect(strFromU8(parts['x-2.csv'])).toBe('c\r\n');
  });

  it('says so when the table already fits in one part', async () => {
    expect(await splitCsv(new File([csv(3)], 'c.csv'), { rows: 10, header: true })).toBe('same');
  });

  it('refuses an empty file', async () => {
    await expect(splitCsv(new File([''], 'c.csv'), { rows: 10, header: true })).rejects.toThrow('empty');
  });
});
