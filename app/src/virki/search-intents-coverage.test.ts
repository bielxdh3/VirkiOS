import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const nodeProcess = globalThis.process;
const { existsSync, readFileSync, readdirSync } = nodeProcess.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, join, resolve } = nodeProcess.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = nodeProcess.getBuiltinModule('node:url') as typeof import('node:url');
const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const nativeToolRoot = resolve(appRoot, 'src/tools');
const externalToolRoot = resolve(appRoot, 'src/external-tools');
const en = parse(readFileSync(resolve(appRoot, 'locales/en.yml'), 'utf8')) as { tools: Record<string, { title?: unknown; description?: unknown }> };
const pt = parse(readFileSync(resolve(appRoot, 'locales/pt.yml'), 'utf8')) as { tools: Record<string, { title?: unknown; description?: unknown }> };

function textValues(value: unknown): string[] {
  return typeof value === 'string' && value.trim() ? [value.trim()] : [];
}

function phrases(path: string, keywords: string[], locale: typeof en): string[] {
  const localized = locale.tools[path.replaceAll('/', '')];
  return [...textValues(localized?.title), ...textValues(localized?.description), ...keywords];
}

function sourceTools() {
  return readdirSync(nativeToolRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(nativeToolRoot, entry.name, 'index.ts')))
    .map((entry) => {
      const source = readFileSync(join(nativeToolRoot, entry.name, 'index.ts'), 'utf8');
      const route = source.match(/^\s*path:\s*(['"`])(\/[^'"`]+)\1/m)?.[2];
      const id = source.match(/^\s*id:\s*(['"`])([^'"`]+)\1/m)?.[2];
      const keywordSource = source.match(/^\s*keywords:\s*\[([^\]]*)\]/ms)?.[1] ?? '';
      const keywords = [...keywordSource.matchAll(/['"`]([^'"`]+)['"`]/g)].map((match) => match[1]);
      return { path: route ?? (id ? `/${id}` : undefined), keywords };
    })
    .filter((tool): tool is { path: string; keywords: string[] } => Boolean(tool.path));
}

function subAppTools() {
  return readdirSync(externalToolRoot)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      const menu = JSON.parse(readFileSync(join(externalToolRoot, name), 'utf8')) as {
        showcase?: boolean;
        tools?: { path: string; keywords?: string[] }[];
      };
      return menu.showcase ? [] : (menu.tools ?? []).map((tool) => ({ path: tool.path, keywords: tool.keywords ?? [] }));
    });
}

describe('tool search phrase coverage', () => {
  it('gives every registered tool phrases in Portuguese and English', () => {
    const tools = [...sourceTools(), ...subAppTools()];
    const uncovered = tools.filter((tool) => !phrases(tool.path, tool.keywords, pt).length || !phrases(tool.path, tool.keywords, en).length);
    expect(uncovered.map((tool) => tool.path)).toEqual([]);
  });
});
