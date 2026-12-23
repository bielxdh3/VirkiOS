import { describe, expect, it } from 'vitest';

const { readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, join, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');

// A browser drops the whole rule when one selector in its list is unknown,
// so an engine-specific pseudo needs a rule of its own.
const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vendorPseudo = /::?-(?:webkit|moz|ms)-/;

function styleFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return styleFiles(path);
    }
    return /\.(?:css|scss|less|vue)$/.test(entry.name) ? [path] : [];
  });
}

function sharedVendorLists(css: string): string[] {
  return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)]
    .map(match => match[1].trim())
    .filter(selector => selector.includes(',') && vendorPseudo.test(selector));
}

function styles(file: string): string {
  const source = readFileSync(file, 'utf8');
  return file.endsWith('.vue')
    ? [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(match => match[1]).join('\n')
    : source;
}

describe('vendor-prefixed selectors', () => {
  it('detects a pseudo-element that shares a selector list', () => {
    const rule = 'a::-webkit-color-swatch,\na::-moz-color-swatch { border: 0; }';
    expect(sharedVendorLists(rule)).toHaveLength(1);
  });

  it('never shares a selector list between engines', () => {
    const offenders = styleFiles(srcDir).flatMap(file =>
      sharedVendorLists(styles(file)).map(selector => `${file.slice(srcDir.length + 1)}: ${selector}`),
    );

    expect(offenders).toEqual([]);
  });
});
