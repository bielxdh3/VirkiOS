import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { splitRecords } from './csv';
import { splitCsv } from './service';

const zipOf = async (file: File | 'same') => unzipSync(new Uint8Array(await (file as File).arrayBuffer()));

describe('csv-split regressions (found in review and in the browser)', () => {
  it('reads a Windows-1252 file without turning accents into replacement characters', async () => {
    // Windows-1252 bytes: one byte per character, so the char code is the byte (é is 0xE9).
    const latin1 = Uint8Array.from('nome\r\nJosé\r\n1\r\n2', (c) => c.charCodeAt(0));
    const parts = await zipOf(await splitCsv(new File([latin1], 'x.csv'), { rows: 1, header: true }));
    expect(strFromU8(parts['x-1.csv'])).not.toContain('�');
    expect(strFromU8(parts['x-1.csv'])).toContain('José');
  });

  it('keeps the BOM of the source in every part, so Excel still reads the accents', async () => {
    const source = new File(['﻿nome\r\nJosé\r\n1\r\n2'], 'x.csv');
    const parts = await zipOf(await splitCsv(source, { rows: 1, header: true }));
    for (const name of Object.keys(parts)) {
      expect(Array.from(parts[name].slice(0, 3))).toEqual([0xEF, 0xBB, 0xBF]);
    }
  });

  it('does not add a BOM when the source had none', async () => {
    const parts = await zipOf(await splitCsv(new File(['a\r\n1\r\n2'], 'x.csv'), { rows: 1, header: true }));
    expect(parts['x-1.csv'][0]).toBe('a'.charCodeAt(0));
  });

  it('treats a quote in the middle of an unquoted field as plain text', () => {
    expect(splitRecords('a,b\n5" pipe,x\n1,2\n3,4')).toEqual(['a,b', '5" pipe,x', '1,2', '3,4']);
  });

  it('still keeps line breaks inside a real quoted field', () => {
    expect(splitRecords('a,"x\ny",b\nc,d,e')).toEqual(['a,"x\ny",b', 'c,d,e']);
    expect(splitRecords('"he said ""hi""\nthere",1\n2,3')).toEqual(['"he said ""hi""\nthere",1', '2,3']);
  });
});
