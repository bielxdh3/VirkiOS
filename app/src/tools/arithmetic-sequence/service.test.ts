// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/arithmetic-sequence/arithmetic-sequence.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { generateArithmeticSequence } from './service';

describe('generateArithmeticSequence', () => {
  it('should generate basic arithmetic sequence', () => {
    const result = generateArithmeticSequence(1, 2, 5, ', ');
    expect(result).toBe('1, 3, 5, 7, 9');
  });

  it('should handle negative first term', () => {
    const result = generateArithmeticSequence(-5, 2, 5, ' ');
    expect(result).toBe('-5 -3 -1 1 3');
  });

  it('should handle negative common difference', () => {
    const result = generateArithmeticSequence(10, -2, 5, ',');
    expect(result).toBe('10,8,6,4,2');
  });

  it('should handle decimal numbers', () => {
    const result = generateArithmeticSequence(1.5, 0.5, 4, ' ');
    expect(result).toBe('1.5 2 2.5 3');
  });

  it('should handle single term sequence', () => {
    const result = generateArithmeticSequence(1, 2, 1, ',');
    expect(result).toBe('1');
  });
});

describe('arithmetic-sequence tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'arithmetic-sequence')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/number/arithmetic-sequence')).toBe('/arithmetic-sequence');
  });

  it('is a text tool without input, with the original options and defaults', async () => {
    expect(await config()).toMatchObject({ template: 'texto', noInput: true, category: 'Maths' });
    expect(await shape()).toEqual([
      ['firstTerm', 'number', 1],
      ['commonDifference', 'number', 2],
      ['numberOfTerms', 'number', 10],
      ['separator', 'text', ', '],
    ]);
  });

  it('keeps the 1 to 1000 terms limit of the original', async () => {
    const { options } = await config();
    expect(options.find((o) => o.key === 'numberOfTerms')).toMatchObject({ min: 1, max: 1000 });
  });

  it('run turns a typed \\n or \\t separator into the real character', async () => {
    const { run } = await config();
    const opts = { firstTerm: 10, commonDifference: -3, numberOfTerms: 3, separator: '\\n' };
    expect(await run({ id: 'texto' }, opts, ctx)).toEqual({ id: 'texto', status: 'ok', text: '10\n7\n4' });
    expect((await run({ id: 'texto' }, { ...opts, separator: '\\t' }, ctx)).text).toBe('10\t7\t4');
  });
});
