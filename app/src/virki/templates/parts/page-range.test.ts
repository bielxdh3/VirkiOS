import { describe, expect, it } from 'vitest';
import { formatPageRange, parsePageRange } from './page-range';

describe('parsePageRange', () => {
  it('reads single pages and ranges, sorted and without repeats', () => {
    expect(parsePageRange('1-3,5', 10)).toEqual({ pages: [1, 2, 3, 5], invalid: [] });
    expect(parsePageRange(' 5 , 1-2 ,2', 10).pages).toEqual([1, 2, 5]);
  });

  it('flags tokens that are not numbers, are reversed, or fall outside the document', () => {
    expect(parsePageRange('a,2', 5)).toEqual({ pages: [2], invalid: ['a'] });
    expect(parsePageRange('4-2', 5)).toEqual({ pages: [], invalid: ['4-2'] });
    expect(parsePageRange('0,6,3-9,5', 5)).toEqual({ pages: [5], invalid: ['0', '6', '3-9'] });
  });

  it('an empty text means no pages and no errors', () => {
    expect(parsePageRange('  ', 5)).toEqual({ pages: [], invalid: [] });
  });
});

describe('formatPageRange', () => {
  it('joins runs into ranges', () => {
    expect(formatPageRange([5, 1, 2, 3])).toBe('1-3,5');
    expect(formatPageRange([])).toBe('');
    expect(formatPageRange([2, 4, 5])).toBe('2,4-5');
  });

  it('round-trips with parsePageRange', () => {
    const text = '1-3,5,8-9';
    expect(formatPageRange(parsePageRange(text, 10).pages)).toBe(text);
  });
});
