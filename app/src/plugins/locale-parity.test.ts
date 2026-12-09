import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

// vite.config.ts swaps `fs` for an empty module in the browser build; getBuiltinModule asks the running Node instead.
const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const read = (name: string) => readFileSync(`${__dirname}/../../locales/${name}.yml`, 'utf8');

// Parse the raw files: a regular .yml import is compiled to message ASTs by the i18n plugin.
function flatten(node: unknown, prefix = '', out: string[] = []): string[] {
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      flatten(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  else {
    out.push(prefix);
  }
  return out;
}

// addFileKind is keyed by the translated noun of the file kind ("image" / "imagem"), so its keys differ per language by design.
const LANGUAGE_SPECIFIC_KEYS = /^vkParts.action.addFileKind./;
const keysOf = (name: string) => new Set(flatten(parse(read(name))).filter((k) => !LANGUAGE_SPECIFIC_KEYS.test(k)));

describe('locale parity (en <-> pt)', () => {
  const enKeys = keysOf('en');
  const ptKeys = keysOf('pt');

  it('every en key exists in pt', () => {
    expect([...enKeys].filter((k) => !ptKeys.has(k))).toEqual([]);
  });

  it('every pt key exists in en', () => {
    expect([...ptKeys].filter((k) => !enKeys.has(k))).toEqual([]);
  });
});
