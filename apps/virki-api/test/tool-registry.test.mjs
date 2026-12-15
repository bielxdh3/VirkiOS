import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(apiRoot, '../..');
const appTools = path.join(repoRoot, 'app/src/tools');
const externalTools = path.join(repoRoot, 'app/src/external-tools');

async function sourceToolIds() {
  const paths = [];
  for (const entry of await readdir(appTools, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(appTools, entry.name, 'index.ts');
    let source;
    try {
      source = await readFile(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }

    const route = source.match(/\bpath\s*:\s*(['"])([^'"]+)\1/);
    if (route) {
      paths.push(route[2]);
      continue;
    }

    if (/\bdefine[A-Za-z]*Tool\s*\(/.test(source)) {
      const id = source.match(/\bid\s*:\s*(['"])([^'"]+)\1/);
      assert.ok(id, `${file} must declare its route ID`);
      paths.push(`/${id[2]}`);
      continue;
    }

    assert.fail(`${file} must expose a static path or a defineVkTool ID`);
  }

  const menus = [];
  for (const entry of await readdir(externalTools, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    menus.push(JSON.parse(await readFile(path.join(externalTools, entry.name), 'utf8')));
  }
  const replacedPaths = new Set(menus.flatMap((menu) => menu.tools.map((tool) => tool.replaces).filter(Boolean)));
  paths.push(...menus.filter((menu) => !menu.showcase).flatMap((menu) => menu.tools.map((tool) => tool.path)));
  return paths.filter((route) => !replacedPaths.has(route)).sort();
}

test('API tool IDs match the native and external tool registries', async () => {
  let json;
  try {
    json = await readFile(path.join(apiRoot, 'src/tool-registry.json'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') assert.fail('API tool registry JSON is missing');
    throw error;
  }
  const registry = JSON.parse(json);
  assert.ok(Array.isArray(registry), 'tool registry must be a JSON array');
  assert.ok(registry.every((id) => typeof id === 'string' && id.startsWith('/')));
  assert.equal(new Set(registry).size, registry.length, 'tool registry must not contain duplicate routes');
  assert.deepEqual(registry, await sourceToolIds());
});
