import { describe, expect, it } from 'vitest';
import { escapeCsvField } from './csv';

describe('escapeCsvField', () => {
  it('leaves a plain cell unquoted', () => {
    expect(escapeCsvField('one', ';')).toBe('one');
  });

  it('quotes a cell that contains the delimiter', () => {
    expect(escapeCsvField('one;two', ';')).toBe('"one;two"');
  });

  it('quotes a cell with a quote and doubles that quote', () => {
    expect(escapeCsvField('say "hi"', ';')).toBe('"say ""hi"""');
  });

  it('quotes a cell with a line break', () => {
    expect(escapeCsvField('a\nb', ',')).toBe('"a\nb"');
    expect(escapeCsvField('a\rb', ',')).toBe('"a\rb"');
  });

  it('quotes a cell with leading or trailing spaces', () => {
    expect(escapeCsvField(' a ', ',')).toBe('" a "');
  });

  it('quotes every cell when asked to', () => {
    expect(escapeCsvField('one', ';', '"', true)).toBe('"one"');
  });

  it('uses the given quote character and doubles it', () => {
    expect(escapeCsvField("it's", ',', "'")).toBe("'it''s'");
  });

  it('leaves the cell as it is when there is no quote character to quote with', () => {
    expect(escapeCsvField('a;b', ';', '', true)).toBe('a;b');
  });
});
