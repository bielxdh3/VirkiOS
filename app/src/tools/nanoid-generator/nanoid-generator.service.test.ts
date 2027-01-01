import { describe, expect, it } from 'vitest';
import { nolookalikes } from 'nanoid-dictionary';
import { createNanoid } from './nanoid-generator.service';

describe('createNanoid', () => {
  it('excludes lookalike characters when every category is disabled', () => {
    const generate = createNanoid({
      length: 64,
      withLowercase: false,
      withUppercase: false,
      withNumbers: false,
      withSymbols: false,
      excludeLookalikes: true,
    });

    for (let run = 0; run < 20; run++) {
      const value = generate();
      expect(value).toHaveLength(64);
      for (const character of value) {
        expect(nolookalikes).toContain(character);
      }
    }
  });

  it('keeps generating values when every category is disabled without the lookalike filter', () => {
    const generate = createNanoid({
      length: 32,
      withLowercase: false,
      withUppercase: false,
      withNumbers: false,
      withSymbols: false,
      excludeLookalikes: false,
    });

    expect(generate()).toHaveLength(32);
  });
});