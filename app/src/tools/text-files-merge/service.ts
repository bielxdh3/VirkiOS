// Joins text files into one, in the order given.
import { stripBom } from '../csv-split/csv';

export type TextSeparator = 'newline' | 'blank' | 'name' | 'none';

const endLine = (text: string) => (text.endsWith('\n') ? text : `${text}\n`);

export async function mergeTextFiles(files: File[], { separator }: { separator: TextSeparator }): Promise<File> {
  const texts = await Promise.all(files.map(async (f) => stripBom(await f.text())));
  let out: string;
  if (separator === 'none') {
    out = texts.join('');
  }
  else if (separator === 'newline') {
    out = texts.map(endLine).join('');
  }
  else if (separator === 'blank') {
    out = texts.map(endLine).join('\n');
  }
  else {
    out = texts.map((text, i) => `=== ${files[i].name} ===\n${endLine(text)}`).join('\n');
  }
  const base = files[0].name.replace(/\.[^.]+$/, '');
  return new File([out], `${base}-merged.txt`, { type: 'text/plain' });
}
