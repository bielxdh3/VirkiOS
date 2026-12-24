import { describe, expect, it } from 'vitest';
import { parse } from 'vue/compiler-sfc';

const { readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, join, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');

// c-button never shrinks, so a row of them that cannot wrap is clipped at 375px
// (the app hides the overflow).
const toolsDir = resolve(dirname(fileURLToPath(import.meta.url)), '../tools');
const buttons = ['c-button', 'n-button'];

function vueFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return vueFiles(path);
    }
    return entry.name.endsWith('.vue') ? [path] : [];
  });
}

function childElements(node: any): any[] {
  return (node.children ?? [])
    .flatMap((child: any) => [child, ...(child.branches ?? [])])
    .filter((child: any) => child.type === 1 || child.type === 9 || child.type === 10)
    .flatMap((child: any) => (child.type === 1 && child.tag !== 'template' ? [child] : childElements(child)));
}

function unwrappableRows(source: string): number[] {
  const { descriptor } = parse(source);
  const css = descriptor.styles.map(style => style.content).join('\n');
  const rulesFor = (name: string) =>
    [...css.matchAll(new RegExp(`\\.${name}(?![\\w-])[^{}]*\\{([^{}]*)`, 'g'))].map(match => match[1]).join(';');
  const rows: number[] = [];

  function visit(node: any) {
    const attributes = new Map<string, string>(
      node.props.filter((prop: any) => prop.type === 6).map((prop: any) => [prop.name, prop.value?.content ?? '']),
    );
    const classes = (attributes.get('class') ?? '').split(/\s+/).filter(Boolean);
    const names = [...attributes.keys(), ...classes];
    const rules = classes.map(rulesFor).join(';');
    const isFlex = names.includes('flex') || /display:\s*(inline-)?flex/.test(rules);
    const wraps = names.some(name => name === 'flex-wrap' || name === 'flex-col')
      || /flex-wrap:\s*wrap|flex-direction:\s*column/.test(rules);
    const children = childElements(node);
    const rowButtons = children.filter(child => buttons.includes(child.tag));
    const repeated = rowButtons.some(child => child.props.some((prop: any) => prop.name === 'for'));

    if (isFlex && !wraps && (rowButtons.length > 1 || repeated)) {
      rows.push(node.loc.start.line);
    }
    children.forEach(visit);
  }

  childElements(descriptor.template?.ast ?? {}).forEach(visit);
  return rows;
}

describe('button rows in tools', () => {
  it('detects a row that cannot wrap', () => {
    const row = '<div flex gap-3><c-button>a</c-button><c-button>b</c-button></div>';
    expect(unwrappableRows(`<template>\n${row}\n</template>`)).toEqual([2]);
  });

  it('wraps every row of buttons so none is clipped on a narrow screen', () => {
    const offenders = vueFiles(toolsDir).flatMap(file =>
      unwrappableRows(readFileSync(file, 'utf8')).map(line => `${file.slice(toolsDir.length + 1)}:${line}`),
    );

    expect(offenders).toEqual([]);
  });
});

describe('narrow screens', () => {
  const source = (path: string) => readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), path), 'utf8');

  it('lets a long one-word tool title break beside the icon tile', () => {
    expect(source('../layouts/tool.layout.vue')).toMatch(/\.n-h1 \{[^}]*overflow-wrap: anywhere;/);
  });

  it('keeps the encoding selects of the Base64 string converter inside the card', () => {
    const converter = source('../tools/base64-string-converter/base64-string-converter.vue');

    expect(converter).not.toContain('width: 400px');
    expect(converter.match(/width: min\(400px, calc\(100vw - 82px\)\)/g)).toHaveLength(2);
  });
});
