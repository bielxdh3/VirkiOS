import { describe, expect, it } from 'vitest';
import { itemsToMarkdown } from './layout';

const item = (str: string, x: number, y: number, size = 12) => ({ str, x, y, size, width: str.length * size * 0.5 });

describe('pdf-to-markdown lists (found in review)', () => {
  it('keeps Brazilian dialogue lines as paragraphs, not bullets', () => {
    const md = itemsToMarkdown([[item('— Olá, disse ela.', 50, 700), item('— Oi, respondeu ele.', 50, 640)]]);
    expect(md).toBe('— Olá, disse ela.\n\n— Oi, respondeu ele.\n');
  });

  it('keeps a line that starts with a dash or an asterisk as text', () => {
    expect(itemsToMarkdown([[item('- cuidado com isto', 50, 700)]])).toBe('- cuidado com isto\n');
    expect(itemsToMarkdown([[item('*nota importante', 50, 700)]])).not.toMatch(/^- /);
  });

  it('still makes lists from real bullet characters and numbers', () => {
    const md = itemsToMarkdown([[item('•', 50, 700), item('one', 62, 700), item('•', 50, 686), item('two', 62, 686)]]);
    expect(md).toBe('- one\n- two\n');
  });
});
