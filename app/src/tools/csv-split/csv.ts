// Small CSV helpers shared by csv-split and csv-merge. They keep quoted fields (and the line breaks inside them) intact.

const BOM = '﻿';
const CANDIDATES = [',', ';', '\t', '|'];

export { BOM, detectDelimiter, formatRecord, parseRecord, splitRecords, stripBom };

const stripBom = (text: string): string => (text.startsWith(BOM) ? text.slice(1) : text);

const FIELD_STARTS = new Set(CANDIDATES);

/**
 * Walks the text and tells the visitor, for each character, whether it sits inside a quoted field. A quote only opens
 * a field when it is the first character of one (RFC 4180), so the inch mark in `5" pipe` is plain text and cannot
 * swallow the rest of the file.
 */
function walk(source: string, visit: (ch: string, inQuotes: boolean) => void) {
  let inQuotes = false;
  let atFieldStart = true;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inQuotes) {
      visit(ch, true);
      if (ch === '"') {
        if (source[i + 1] === '"') {
          visit('"', true);
          i++;
        }
        else {
          inQuotes = false;
        }
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
      visit(ch, true);
      continue;
    }
    visit(ch, false);
    atFieldStart = ch === '\n' || ch === '\r' || FIELD_STARTS.has(ch);
  }
}

/** Cuts the text into raw records; a line break inside quotes does not end a record, and a blank last line is dropped. */
function splitRecords(text: string): string[] {
  const source = stripBom(text);
  const records: string[] = [];
  let current = '';
  let lastWasCR = false;
  walk(source, (ch, inQuotes) => {
    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      // A CRLF pair is one line break.
      if (!(ch === '\n' && lastWasCR)) {
        records.push(current);
        current = '';
      }
      lastWasCR = ch === '\r';
      return;
    }
    lastWasCR = false;
    current += ch;
  });
  if (current !== '') {
    records.push(current);
  }
  return records;
}

/** Picks the separator that shows up most outside quotes in the first record (comma wins a tie). */
function detectDelimiter(sample: string): string {
  const first = splitRecords(sample)[0] ?? '';
  const counts = new Map(CANDIDATES.map((d) => [d, 0]));
  walk(first, (ch, inQuotes) => {
    if (!inQuotes && counts.has(ch)) {
      counts.set(ch, counts.get(ch)! + 1);
    }
  });
  let best = ',';
  for (const d of CANDIDATES) {
    if (counts.get(d)! > counts.get(best)!) {
      best = d;
    }
  }
  return best;
}

function parseRecord(record: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < record.length; i++) {
    const ch = record[i];
    if (inQuotes) {
      if (ch === '"') {
        if (record[i + 1] === '"') {
          current += '"';
          i++;
        }
        else {
          inQuotes = false;
        }
      }
      else {
        current += ch;
      }
    }
    else if (ch === '"' && current === '') {
      inQuotes = true;
    }
    else if (ch === delimiter) {
      fields.push(current);
      current = '';
    }
    else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function formatRecord(fields: string[], delimiter: string): string {
  return fields
    .map((field) => (field.includes(delimiter) || /["\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field))
    .join(delimiter);
}
