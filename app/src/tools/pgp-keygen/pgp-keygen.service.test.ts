import { describe, expect, it } from 'vitest';
import { isValidPgpRsaBits } from './pgp-keygen.service';

describe('pgp-keygen', () => {
  describe('isValidPgpRsaBits()', () => {
    it('accepts multiples of 8 from 2048 through 16384 bits', () => {
      expect(isValidPgpRsaBits(2048)).toBe(true);
      expect(isValidPgpRsaBits(4096)).toBe(true);
      expect(isValidPgpRsaBits(16384)).toBe(true);
    });

    it('rejects sizes OpenPGP cannot generate and values that are not multiples of 8', () => {
      expect(isValidPgpRsaBits(256)).toBe(false);
      expect(isValidPgpRsaBits(1024)).toBe(false);
      expect(isValidPgpRsaBits(2040)).toBe(false);
      expect(isValidPgpRsaBits(2049)).toBe(false);
      expect(isValidPgpRsaBits(16392)).toBe(false);
      expect(isValidPgpRsaBits(Number.NaN)).toBe(false);
    });
  });
});