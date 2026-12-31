import { describe, expect, it } from 'vitest';
import { analyzeGtin } from './gtin-validator.service';

describe('gtin-validator service', () => {
  it('validates and describes every GTIN format', () => {
    expect(analyzeGtin('12341238')).toEqual({
      isValid: true,
      error: '',
      format: 'GTIN-8',
      minified: '12341238',
      minifiedFormat: 'GTIN-8',
      checkDigit: '8',
    });
    expect(analyzeGtin('722510035005')).toEqual({
      isValid: true,
      error: '',
      format: 'GTIN-12',
      minified: '722510035005',
      minifiedFormat: 'GTIN-12',
      checkDigit: '5',
    });
    expect(analyzeGtin('5901234123457')).toEqual({
      isValid: true,
      error: '',
      format: 'GTIN-13',
      minified: '5901234123457',
      minifiedFormat: 'GTIN-13',
      checkDigit: '7',
    });
    expect(analyzeGtin('00614141453245')).toEqual({
      isValid: true,
      error: '',
      format: 'GTIN-14',
      minified: '614141453245',
      minifiedFormat: 'GTIN-12',
      checkDigit: '5',
    });
    expect(analyzeGtin(' 0722510035005 ')).toEqual({
      isValid: true,
      error: '',
      format: 'GTIN-13',
      minified: '722510035005',
      minifiedFormat: 'GTIN-12',
      checkDigit: '5',
    });
  });

  it('returns null for blank input', () => {
    expect(analyzeGtin('')).toBeNull();
    expect(analyzeGtin('   \n\t')).toBeNull();
  });

  it('reports invalid characters, length and check digit clearly', () => {
    expect(analyzeGtin('abc')).toEqual({
      isValid: false,
      error: 'GTIN must contain only digits.',
      format: '',
      minified: '',
      minifiedFormat: '',
      checkDigit: '',
    });
    expect(analyzeGtin('84656')).toEqual({
      isValid: false,
      error: 'GTIN must have 8, 12, 13 or 14 digits.',
      format: '',
      minified: '',
      minifiedFormat: '',
      checkDigit: '',
    });
    expect(analyzeGtin('078000053404')).toEqual({
      isValid: false,
      error: 'GTIN check digit is invalid.',
      format: '',
      minified: '',
      minifiedFormat: '',
      checkDigit: '1',
    });
    expect(analyzeGtin('12341239')).toEqual({
      isValid: false,
      error: 'GTIN check digit is invalid.',
      format: '',
      minified: '',
      minifiedFormat: '',
      checkDigit: '8',
    });
  });
});