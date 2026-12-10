import { describe, expect, it } from 'vitest';
import { bodySize, linesToMarkdown, pageLines } from './pdf';
import type { PdfTextItem } from './pdf';

const item = (str: string, y: number, size = 12): PdfTextItem => ({ str, transform: [size, 0, 0, size, 50, y], height: size });

describe('pageLines', () => {
  it('joins the pieces of one line and splits lines by their height on the page', () => {
    const lines = pageLines([item('Hello ', 700), item('world', 700), item('Next line', 686)], 1);
    expect(lines.map((l) => l.text)).toEqual(['Hello world', 'Next line']);
  });

  it('takes the biggest text of a line as its size and skips empty pieces', () => {
    const lines = pageLines([item('1', 700, 30), item('', 700), item(' Title', 700, 12)], 1);
    expect(lines).toHaveLength(1);
    expect(lines[0].size).toBe(30);
  });
});

describe('linesToMarkdown', () => {
  const page = (items: PdfTextItem[]) => pageLines(items, 1);

  it('makes headings from text bigger than the body, by how much bigger', () => {
    const lines = page([
      item('Big title', 760, 24),
      item('Subtitle here', 730, 18),
      item('This is the body text of the document and it is long enough to be the main size.', 700),
      item('It goes on in a second line of the same paragraph.', 686),
    ]);
    expect(bodySize(lines)).toBe(12);
    expect(linesToMarkdown([lines])).toBe('# Big title\n\n## Subtitle here\n\nThis is the body text of the document and it is long enough to be the main size. It goes on in a second line of the same paragraph.\n');
  });

  it('starts a new paragraph after a big gap and joins a hyphenated word', () => {
    const lines = page([item('First para-', 700), item('graph continues', 686), item('Second paragraph', 640)]);
    expect(linesToMarkdown([lines])).toBe('First paragraph continues\n\nSecond paragraph\n');
  });

  it('keeps bullet and numbered lists as lists', () => {
    const lines = page([item('Intro text that is the body', 720), item('• apples', 700), item('• pears', 686), item('1. first', 650), item('2) second', 636)]);
    expect(linesToMarkdown([lines])).toBe('Intro text that is the body\n\n- apples\n- pears\n\n1. first\n2. second\n');
  });

  it('carries a paragraph over a page break', () => {
    const first = pageLines([item('The sentence starts here and', 80)], 1);
    const second = pageLines([item('ends on the next page', 760)], 2);
    expect(linesToMarkdown([first, second])).toBe('The sentence starts here and ends on the next page\n');
  });
});
