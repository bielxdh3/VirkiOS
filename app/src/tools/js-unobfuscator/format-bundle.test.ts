import { describe, expect, it } from 'vitest';
import { formatBundle } from './format-bundle';

describe('formatBundle', () => {
  it('returns an empty string when webcrack did not unpack a bundle', () => {
    expect(formatBundle(undefined)).toBe('');
    expect(formatBundle(null)).toBe('');
    expect(formatBundle({ type: 'browserify', entryId: '1' })).toBe('');
  });

  it('formats bundle metadata and module code in map order', () => {
    const bundle = {
      type: 'browserify',
      entryId: '1',
      modules: new Map([
        ['1', { id: '1', path: 'index.js', code: 'module.exports = 42;' }],
        ['2', { id: '2', path: 'utils.js', code: 'export const x = 1;' }],
      ]),
    };

    expect(formatBundle(bundle)).toBe(
      '// browserify bundle, entry: 1\n\n// index.js\nmodule.exports = 42;\n\n// utils.js\nexport const x = 1;',
    );
  });
});