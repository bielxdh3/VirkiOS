import { describe, expect, it } from 'vitest';
import { detectDelimiter, formatRecord, parseRecord, splitRecords } from './csv';

describe('csv helpers', () => {
  it('splits records but keeps a line break that sits inside quotes', () => {
    const text = '﻿name,note\r\nAna,"line one\nline two"\r\nBia,ok\n';
    expect(splitRecords(text)).toEqual(['name,note', 'Ana,"line one\nline two"', 'Bia,ok']);
  });

  it('finds the separator, including the Brazilian semicolon', () => {
    expect(detectDelimiter('a;b;c')).toBe(';');
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('a\tb')).toBe('\t');
    expect(detectDelimiter('"x;y",b,c')).toBe(',');
  });

  it('reads and writes quoted fields', () => {
    expect(parseRecord('Ana,"Silva, Maria","diz ""oi"""', ',')).toEqual(['Ana', 'Silva, Maria', 'diz "oi"']);
    expect(formatRecord(['Ana', 'Silva; Maria', 'x'], ';')).toBe('Ana;"Silva; Maria";x');
  });
});
