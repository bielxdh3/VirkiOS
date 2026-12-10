// Joins CSV files into one. With a header the tables are matched by column name; each file keeps its own separator
// when read, and the result uses the first file's separator, a BOM (so Excel reads accents) and CRLF line endings.
import { readText } from '@/virki/kit/read-text';
import { BOM, detectDelimiter, formatRecord, parseRecord, splitRecords } from '../csv-split/csv';

export class EmptyCsvError extends Error {
  constructor() {
    super('empty');
    this.name = 'EmptyCsvError';
  }
}

/** Same-named columns of one file become `id`, `id_2`, `id_3`, so none of them overwrites another. */
function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 || name === '' ? name : `${name}_${count}`;
  });
}

export async function mergeCsv(files: File[], { header }: { header: boolean }): Promise<File> {
  const tables: { delimiter: string; rows: string[][] }[] = [];
  for (const file of files) {
    const text = await readText(file);
    const records = splitRecords(text).filter((r) => r.trim() !== '');
    if (records.length > 0) {
      const delimiter = detectDelimiter(text);
      tables.push({ delimiter, rows: records.map((r) => parseRecord(r, delimiter)) });
    }
  }
  if (tables.length === 0) {
    throw new EmptyCsvError();
  }
  const delimiter = tables[0].delimiter;
  const lines: string[] = [];
  if (header) {
    // A column is identified by its name, or by its position for cells that sit past the end of the header.
    const keys: string[] = [];
    const labels = new Map<string, string>();
    const place = (key: string, label: string) => {
      if (!labels.has(key)) {
        keys.push(key);
        labels.set(key, label);
      }
    };
    const keyed = tables.map(({ rows }) => {
      const names = uniqueNames(rows[0]);
      const width = Math.max(...rows.map((r) => r.length));
      const columnKeys = Array.from({ length: width }, (_, i) => (i < names.length ? `name:${names[i]}` : `extra:${i}`));
      columnKeys.forEach((key, i) => place(key, i < names.length ? names[i] : ''));
      return columnKeys;
    });
    lines.push(formatRecord(keys.map((k) => labels.get(k)!), delimiter));
    tables.forEach(({ rows }, t) => {
      for (const row of rows.slice(1)) {
        const out = Array.from({ length: keys.length }, () => '');
        row.forEach((value, i) => {
          out[keys.indexOf(keyed[t][i])] = value;
        });
        lines.push(formatRecord(out, delimiter));
      }
    });
  }
  else {
    for (const { rows } of tables) {
      rows.forEach((row) => lines.push(formatRecord(row, delimiter)));
    }
  }
  const base = files[0].name.replace(/\.[^.]+$/, '');
  return new File([`${BOM}${lines.join('\r\n')}\r\n`], `${base}-merged.csv`, { type: 'text/csv' });
}
