// Follows SnapOtter's bulk rename (apps/api/src/routes/tools/bulk-rename.ts, AGPL-3.0): a pattern and a start number.
// Here the pattern also knows {name}, {ext} and {date}, and the files come back in a ZIP.
export { renameAll, renameOne, safeName };

const FORBIDDEN = new RegExp(`[\\/:*?"<>|${String.fromCharCode(0)}-${String.fromCharCode(31)}]`, 'g');

/** A file name the major systems accept: no slashes or other reserved characters, no trailing dots or spaces. */
const safeName = (name: string) => name.replace(FORBIDDEN, '_').replace(/[. ]+$/, '').trim();

function splitName(file: string): { base: string; ext: string } {
  const dot = file.lastIndexOf('.');
  return dot > 0 ? { base: file.slice(0, dot), ext: file.slice(dot + 1) } : { base: file, ext: '' };
}

/**
 * New name for one file. Tokens: {n} the number (zero-padded to `digits`), {name} the old name without extension,
 * {ext} the extension, {date} the date as YYYY-MM-DD. If the pattern has no {ext}, the old extension is kept.
 */
function renameOne(file: string, pattern: string, index: number, digits: number, date: string): string {
  const { base, ext } = splitName(file);
  const hasExt = pattern.includes('{ext}');
  const filled = pattern
    .replaceAll('{n}', String(index).padStart(digits, '0'))
    .replaceAll('{name}', base)
    .replaceAll('{date}', date)
    .replaceAll('{ext}', ext);
  const clean = safeName(filled) || 'file';
  return hasExt || !ext ? clean : `${clean}.${ext}`;
}

/** Names for a whole list, in order. A name that would repeat gets " (2)", " (3)"... so nothing is overwritten. */
function renameAll(files: string[], pattern: string, start: number, digits: number, date: string): string[] {
  const used = new Map<string, number>();
  return files.map((file, i) => {
    const name = renameOne(file, pattern, start + i, digits, date);
    const key = name.toLowerCase();
    const seen = used.get(key) ?? 0;
    used.set(key, seen + 1);
    if (seen === 0) {
      return name;
    }
    const { base, ext } = splitName(name);
    return ext ? `${base} (${seen + 1}).${ext}` : `${base} (${seen + 1})`;
  });
}
