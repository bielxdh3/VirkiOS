import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { parse } from 'yaml';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { tools: enTools } = parse(readFileSync(resolve(appRoot, 'locales/en.yml'), 'utf8'));
const { tools: ptTools } = parse(readFileSync(resolve(appRoot, 'locales/pt.yml'), 'utf8'));

function phraseList(path, keywords, localeTools) {
  const localized = localeTools[path.replaceAll('/', '')];
  return [localized?.title, localized?.description, ...keywords]
    .filter((phrase) => typeof phrase === 'string' && phrase.trim().length > 0)
    .map((phrase) => phrase.trim());
}

function readNativeTools() {
  const toolsRoot = resolve(appRoot, 'src/tools');
  return readdirSync(toolsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(toolsRoot, entry.name, 'index.ts')))
    .map((entry) => {
      const source = readFileSync(join(toolsRoot, entry.name, 'index.ts'), 'utf8');
      const path = source.match(/^\s*path:\s*(['"`])(\/[^'"`]+)\1/m)?.[2]
        ?? `/${source.match(/^\s*id:\s*(['"`])([^'"`]+)\1/m)?.[2] ?? entry.name}`;
      const keywordSource = source.match(/^\s*keywords:\s*\[([^\]]*)\]/ms)?.[1] ?? '';
      const keywords = [...keywordSource.matchAll(/['"`]([^'"`]+)['"`]/g)].map((match) => match[1]);
      return { path, keywords: keywords.length ? keywords : [path.split('/').at(-1)] };
    });
}

function readExternalTools() {
  const externalRoot = resolve(appRoot, 'src/external-tools');
  return readdirSync(externalRoot)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      const menu = JSON.parse(readFileSync(join(externalRoot, name), 'utf8'));
      return menu.showcase ? [] : (menu.tools ?? []).map((tool) => ({ path: tool.path, keywords: tool.keywords ?? [] }));
    });
}

test('every registered tool has a searchable phrase in Portuguese and English', () => {
  const uncovered = [...readNativeTools(), ...readExternalTools()]
    .filter((tool) => !phraseList(tool.path, tool.keywords, ptTools).length || !phraseList(tool.path, tool.keywords, enTools).length)
    .map((tool) => tool.path);

  assert.deepEqual(uncovered, [], `add pt and en search phrases for: ${uncovered.join(', ')}`);
});
