import { afterEach, describe, expect, it } from 'vitest';

// vite.config.ts swaps Node builtins for browser shims in tests; ask the running Node for the real ones.
const nodeProcess = globalThis.process;
const { spawnSync } = nodeProcess.getBuiltinModule('node:child_process') as typeof import('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = nodeProcess.getBuiltinModule('node:fs') as typeof import('node:fs');
const { tmpdir } = nodeProcess.getBuiltinModule('node:os') as typeof import('node:os');
const { join } = nodeProcess.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = nodeProcess.getBuiltinModule('node:url') as typeof import('node:url');

const script = fileURLToPath(new URL('../../../../apps/bentopdf/patch-libreoffice-assets.mjs', import.meta.url));
const WORKER_FROM = 'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):d=c.documentLoad(i)';
const WORKER_TO = 'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):t?.toLowerCase()==="xlsx"?d=c.documentLoadWithOptions(i,"FilterName=Calc MS Excel 2007 XML"):t?.toLowerCase()==="odg"?d=c.documentLoadWithOptions(i,"FilterName=draw8"):d=c.documentLoad(i)';

const dirs: string[] = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'virki-lo-patch-'));
  dirs.push(dir);
  return dir;
}

function writeAssets(dir: string) {
  writeFileSync(join(dir, 'soffice.js'), 'var pthreadPoolSize=4;\n__emscripten_thread_init(tb,!ENVIRONMENT_IS_WORKER,1,!ENVIRONMENT_IS_WEB,2097152,false);\n');
  writeFileSync(join(dir, 'browser.worker.global.js'), `export function load(t, i, o) { let d; const c = {}; ${WORKER_FROM}; return d; }\n`);
}

function patch(dir: string) {
  return spawnSync(nodeProcess.execPath, [script, dir], { encoding: 'utf8' });
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('LibreOffice WASM asset patch', () => {
  it('applies the worker fixes exactly once and tolerates an already patched directory', () => {
    const dir = tempDir();
    writeAssets(dir);
    const first = patch(dir);
    expect(first.status, first.stderr).toBe(0);
    expect(readFileSync(join(dir, 'soffice.js'), 'utf8')).toContain('var pthreadPoolSize=8;');
    expect(readFileSync(join(dir, 'soffice.js'), 'utf8')).toContain('__emscripten_thread_init(tb,1,1,0,2097152,false);');
    const worker = readFileSync(join(dir, 'browser.worker.global.js'), 'utf8');
    expect(worker).toContain(WORKER_TO);
    expect(worker).not.toContain(WORKER_FROM);

    const second = patch(dir);
    expect(second.status, second.stderr).toBe(0);
    expect(readFileSync(join(dir, 'soffice.js'), 'utf8')).toContain('var pthreadPoolSize=8;');
    expect(readFileSync(join(dir, 'browser.worker.global.js'), 'utf8')).toBe(worker);
  });

  it('refuses upstream files without the expected anchors', () => {
    const dir = tempDir();
    writeAssets(dir);
    writeFileSync(join(dir, 'soffice.js'), 'var pthreadPoolSize=4;\n');
    const result = patch(dir);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('expected source text exactly once');
    expect(readFileSync(join(dir, 'soffice.js'), 'utf8')).toBe('var pthreadPoolSize=4;\n');
  });
});