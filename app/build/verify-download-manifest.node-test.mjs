import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

async function verifier() {
  return import('./verify-download-manifest.mjs');
}

function fixture(root, omit) {
  const output = join(root, 'dist');
  const manifest = {
    core: { entry: 'assets/core.js', files: ['assets/core.js'] },
    tools: { '/sample': { files: ['assets/tool.js', 'assets/worker.mjs'] } },
    locales: { pt: { files: ['assets/pt.js'] } },
  };
  for (const file of ['assets/core.js', 'assets/tool.js', 'assets/worker.mjs', 'assets/pt.js']) {
    if (file === omit) continue;
    const path = join(output, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'fixture');
  }
  writeFileSync(join(output, 'virki-download.json'), JSON.stringify(manifest));
  return output;
}

test('passes when every core, tool, and locale file exists in the build output', async () => {
  const root = mkdtempSync(join(tmpdir(), 'virki-download-manifest-'));
  try {
    const output = fixture(root);
    const { verifyDownloadManifest } = await verifier();
    assert.equal(verifyDownloadManifest(output), undefined);
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('fails with the missing manifest path when an output file was not emitted', async () => {
  const root = mkdtempSync(join(tmpdir(), 'virki-download-manifest-'));
  try {
    const output = fixture(root, 'assets/worker.mjs');
    const { verifyDownloadManifest } = await verifier();
    assert.throws(() => verifyDownloadManifest(output), /assets\/worker\.mjs/);
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('all files in the final Vite manifest exist in dist', async () => {
  const output = resolve(import.meta.dirname, '../dist');
  assert.ok(existsSync(join(output, 'virki-download.json')), 'run this check after pnpm build');
  const { verifyDownloadManifest } = await verifier();
  assert.equal(verifyDownloadManifest(output), undefined);
});
