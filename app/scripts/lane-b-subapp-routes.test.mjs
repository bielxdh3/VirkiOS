import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const externalToolsRoot = path.join(appRoot, 'src', 'external-tools');
const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const menuFiles = readdirSync(externalToolsRoot).filter((name) => name.endsWith('.json')).sort();
const menus = menuFiles.map((name) => ({
  app: path.basename(name, '.json'),
  menu: JSON.parse(readFileSync(path.join(externalToolsRoot, name), 'utf8')),
}));
const omniSource = readFileSync(path.join(appRoot, 'src', 'virki', 'omni', 'migrated.ts'), 'utf8');
const omniRedirects = new Map(
  [...omniSource.matchAll(/^\s*'(?<from>\/omni\/[^']+)':\s*'(?<to>[^']+)'/gm)]
    .map((match) => [match.groups.from, match.groups.to]),
);

const cases = menus.flatMap(({ app, menu }) => menu.tools.map((tool) => {
  const redirectTo = app === 'omnitools' ? omniRedirects.get(tool.path) : tool.replaces;
  return {
    app,
    path: tool.path,
    redirectTo,
    expectedHeader: app,
  };
}));

async function checkRoute(routeCase) {
  const response = await fetch(new URL(routeCase.path, baseUrl), {
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });
  const location = response.headers.get('location');
  const result = { path: routeCase.path, app: routeCase.app, status: response.status };

  if (routeCase.redirectTo) {
    const target = location ? new URL(location, baseUrl).pathname : null;
    if (response.status !== 301 || target !== routeCase.redirectTo) {
      result.error = `expected 301 to ${routeCase.redirectTo}, got ${response.status} to ${target ?? '(no Location)'}`;
    } else {
      result.kind = 'redirect';
    }
  } else {
    const contentType = response.headers.get('content-type') ?? '';
    const appHeader = response.headers.get('x-virki-sub-app');
    if (response.status !== 200) {
      result.error = `expected HTTP 200, got ${response.status}`;
    } else if (!/^text\/html(?:;|$)/i.test(contentType)) {
      result.error = `expected HTML, got ${contentType || '(no Content-Type)'}`;
    } else if (appHeader !== routeCase.expectedHeader) {
      result.error = `expected x-virki-sub-app: ${routeCase.expectedHeader}, got ${appHeader ?? '(missing)'}`;
    } else {
      result.kind = 'active-sub-app';
    }
  }

  await response.body?.cancel();
  return result;
}

test('every lane B catalog route dispatches to its sub-app or exact native redirect', async () => {
  assert.equal(cases.length, 178, 'the four source catalogs should contain exactly 178 lane B entries');
  assert.equal(new Set(cases.map(({ path: route }) => route)).size, cases.length, 'catalog routes must be unique');
  assert.equal(omniRedirects.size, 66, 'the OmniTools legacy redirect map should cover 66 catalog routes');

  const results = [];
  for (let offset = 0; offset < cases.length; offset += 4) {
    const batch = cases.slice(offset, offset + 4);
    const settled = await Promise.allSettled(batch.map(checkRoute));
    settled.forEach((item, index) => {
      if (item.status === 'fulfilled') {
        results.push(item.value);
      } else {
        results.push({
          path: batch[index].path,
          app: batch[index].app,
          error: item.reason instanceof Error ? item.reason.message : String(item.reason),
        });
      }
    });
  }

  const failures = results.filter((result) => result.error);
  const redirects = results.filter((result) => result.kind === 'redirect').length;
  const active = results.filter((result) => result.kind === 'active-sub-app').length;
  console.log(`[lane B routes] tested=${results.length} redirects=${redirects} active=${active} failing=${failures.length}`);
  if (failures.length) {
    const details = failures.slice(0, 25).map(({ path: route, error }) => `${route}: ${error}`).join('\n');
    throw new Error(`${failures.length} lane B route checks failed:\n${details}`);
  }

  assert.equal(redirects, 70, 'four BentoPDF and 66 OmniTools routes should redirect to native tools');
  assert.equal(active, 108, 'all remaining catalog entries should reach their owning sub-app');
});
