// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/generate/generate.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { listOfIntegers } from './service';

describe('listOfIntegers function', () => {
  it('should generate a list of integers with comma separator', () => {
    const initialValue = 1;
    const step = 2;
    const count = 5;
    const separator = ', ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('1, 3, 5, 7, 9');
  });

  it('should generate a list of integers with dash separator', () => {
    const initialValue = 0;
    const step = 3;
    const count = 4;
    const separator = ' - ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('0 - 3 - 6 - 9');
  });

  it('should handle negative initial value and step', () => {
    const initialValue = -10;
    const step = -2;
    const count = 5;
    const separator = ' ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('-10 -12 -14 -16 -18');
  });

  it('should handle negative initial value and positive step', () => {
    const initialValue = -10;
    const step = 2;
    const count = 5;
    const separator = ' ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('-10 -8 -6 -4 -2');
  });

  it('should float value', () => {
    const initialValue = -10;
    const step = 2.5;
    const count = 5;
    const separator = ' ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('-10 -7.5 -5 -2.5 0');
  });

  it('should generate a constant sequence if the step is 0', () => {
    const initialValue = 1;
    const step = 0;
    const count = 5;
    const separator = ' ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('1 1 1 1 1');
  });

  it('should generate a constant sequence if the step is 0', () => {
    const initialValue = 1;
    const step = 0;
    const count = 5;
    const separator = ' ';

    const result = listOfIntegers(initialValue, count, step, separator);
    expect(result).toBe('1 1 1 1 1');
  });
});

describe('number-generator tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'number-generator')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/number/generate')).toBe('/number-generator');
  });

  it('is a text tool without input, with the original options and defaults', async () => {
    expect(await config()).toMatchObject({ template: 'texto', noInput: true, category: 'Maths' });
    expect(await shape()).toEqual([
      ['firstValue', 'number', 1],
      ['step', 'number', 1],
      ['numberOfNumbers', 'number', 10],
      ['separator', 'text', '\\n'],
    ]);
  });

  it('run with the defaults gives one number per line, as the original screen shows', async () => {
    const { run, options } = await config();
    const defaults = Object.fromEntries(options.map((o) => [o.key, o.default]));
    expect(await run({ id: 'texto' }, defaults, ctx)).toEqual({ id: 'texto', status: 'ok', text: '1\n2\n3\n4\n5\n6\n7\n8\n9\n10' });
  });
});
