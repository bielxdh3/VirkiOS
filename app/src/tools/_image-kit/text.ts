// Text layout that does not need a canvas: the caller passes how to measure a string.
export { wrapText };

/** Breaks `text` into lines no wider than `maxWidth` (words are kept whole unless one word is wider than a line). */
function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (!line || measure(tryLine) <= maxWidth) {
        line = tryLine;
        continue;
      }
      lines.push(line);
      line = word;
    }
    lines.push(line);
  }
  // An over-long single word is cut by characters.
  return lines.flatMap((line) => (measure(line) <= maxWidth || line.length < 2 ? [line] : breakWord(line, maxWidth, measure)));
}

function breakWord(word: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  let part = '';
  for (const ch of word) {
    if (part && measure(part + ch) > maxWidth) {
      out.push(part);
      part = ch;
    }
    else {
      part += ch;
    }
  }
  return part ? [...out, part] : out;
}

/** Font stacks the text tools offer (all are on every system, so the canvas never waits for a download). */
export const FONT_STACKS = {
  sans: 'system-ui, "Segoe UI", Roboto, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Consolas, "Courier New", monospace',
  impact: 'Impact, "Arial Narrow Bold", "Arial Black", sans-serif',
} as const;
export type FontName = keyof typeof FONT_STACKS;
