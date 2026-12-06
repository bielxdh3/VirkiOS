export { parsePageRange, formatPageRange };

/**
 * Reads "1-3,5" into page numbers (sorted, no repeats). A token that is not a number, is reversed, or falls outside
 * 1..total is returned in `invalid` as a whole and none of its pages are used.
 */
function parsePageRange(text: string, total: number): { pages: number[]; invalid: string[] } {
  const pages = new Set<number>();
  const invalid: string[] = [];
  for (const raw of text.split(',')) {
    const token = raw.trim();
    if (!token) {
      continue;
    }
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    const from = m ? Number(m[1]) : 0;
    const to = m ? Number(m[2] ?? m[1]) : 0;
    if (!m || from < 1 || to < from || to > total) {
      invalid.push(token.replace(/\s+/g, ''));
      continue;
    }
    for (let n = from; n <= to; n++) {
      pages.add(n);
    }
  }
  return { pages: [...pages].sort((a, b) => a - b), invalid };
}

/** [1,2,3,5] becomes "1-3,5". */
function formatPageRange(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) {
      j++;
    }
    parts.push(j > i ? `${sorted[i]}-${sorted[j]}` : String(sorted[i]));
    i = j;
  }
  return parts.join(',');
}
