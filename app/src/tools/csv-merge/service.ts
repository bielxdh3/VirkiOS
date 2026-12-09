// Joins CSV files into one. With a header the tables are matched by column name; each file keeps its own separator
// when read, and the result uses the first file's separator, a BOM (so Excel reads accents) and CRLF line endings.
import { BOM, detectDelimiter, formatRecord, parseRecord, splitRecords } from '../csv-split/csv';

export class EmptyCsvError extends Error {
  constructor() {
    super('empty');
    this.name = 'EmptyCsvError';
  }
}

export async function mergeCsv(files: File[], { header }: { header: boolean }): Promise<File> {
  const tables: { delimiter: string; rows: string[][] }[] = [];
  for (const file of files) {
    const text = await file.text();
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
    const columns: string[] = [];
    for (const { rows } of tables) {
      for (const name of rows[0]) {
        if (!columns.includes(name)) {
          columns.push(name);
        }
      }
    }
    lines.push(formatRecord(columns, delimiter));
    for (const { rows } of tables) {
      const index = rows[0].map((name) => columns.indexOf(name));
      for (const row of rows.slice(1)) {
        const out = Array.from({ length: columns.length }, () => '');
        row.forEach((value, i) => {
          if (index[i] !== undefined) {
            out[index[i]] = value;
          }
        });
        lines.push(formatRecord(out, delimiter));
      }
    }
  }
  else {
    for (const { rows } of tables) {
      rows.forEach((row) => lines.push(formatRecord(row, delimiter)));
    }
  }
  const base = files[0].name.replace(/\.[^.]+$/, '');
  return new File([`${BOM}${lines.join('\r\n')}\r\n`], `${base}-merged.csv`, { type: 'text/csv' });
}
