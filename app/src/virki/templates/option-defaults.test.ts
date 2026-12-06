// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fakeConfig } from './fake-tool';
import { optionDefaults } from './option-defaults';

describe('optionDefaults', () => {
  it('uses the default, then the first value, then a neutral value per kind, for main and advanced options', () => {
    const config = fakeConfig({
      options: [
        { kind: 'segmented', key: 'a', values: ['x', 'y'] },
        { kind: 'text', key: 'b' },
        { kind: 'toggle', key: 'c' },
        { kind: 'range', key: 'd', min: 5, max: 9 },
        { kind: 'number', key: 'e', default: 3 },
      ],
      advanced: [{ group: 'g', icon: fakeConfig().icon, options: [{ kind: 'checkbox', key: 'f', default: true }] }],
    });
    expect(optionDefaults(config)).toEqual({ a: 'x', b: '', c: false, d: 5, e: 3, f: true });
  });
});
