// Splits a CSV into parts of N rows each, zipped. Records are copied as they are, so quoted fields stay untouched.
import { strToU8, zipSync } from 'fflate';
import { hasUtf8Bom, readText } from '@/virki/kit/read-text';
import { BOM, splitRecords } from './csv';

export class EmptyCsvError extends Error {
  constructor() {
    super('empty');
    this.name = 'EmptyCsvError';
  }
}

export interface SplitOptions {
  /** Data rows per part (the header does not count). */
  rows: number;
  /** The first line is a header, repeated at the top of every part. */
  header: boolean;
}

export async function splitCsv(file: File, { rows, header }: SplitOptions): Promise<File | 'same'> {
  // A file that came with a BOM (Excel's UTF-8) keeps it in every part, or Excel would read the accents as ANSI.
  const bom = hasUtf8Bom(new Uint8Array(await file.slice(0, 3).arrayBuffer()));
  const records = splitRecords(await readText(file)).filter((r) => r.trim() !== '');
  if (records.length === 0) {
    throw new EmptyCsvError();
  }
  const head = header ? records.slice(0, 1) : [];
  const body = header ? records.slice(1) : records;
  const size = Math.max(1, Math.floor(rows));
  if (body.length <= size) {
    return 'same';
  }
  const base = file.name.replace(/\.[^.]+$/, '');
  const parts: Record<string, Uint8Array> = {};
  for (let i = 0, n = 1; i < body.length; i += size, n++) {
    const lines = [...head, ...body.slice(i, i + size)];
    parts[`${base}-${n}.csv`] = strToU8(`${bom ? BOM : ''}${lines.join('\r\n')}\r\n`);
  }
  return new File([zipSync(parts)], `${base}-parts.zip`, { type: 'application/zip' });
}
