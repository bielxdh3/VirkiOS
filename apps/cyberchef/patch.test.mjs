import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));

test('CyberChef patch inserts Virki navigation, attribution, and license links', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'virki-cyberchef-patch-'));
  const source = path.join(root, 'source');
  const htmlDir = path.join(source, 'src', 'web', 'html');
  mkdirSync(htmlDir, { recursive: true });
  writeFileSync(path.join(htmlDir, 'index.html'), `<!doctype html>
<html><head><title>CyberChef</title>
<link rel="icon" type="image/ico" href="<%- require('../static/images/favicon.ico') %>" />
</head><body><div id="banner" class="row">CyberChef navigation</div>
<div tabindex="0" id="content-wrapper">CyberChef tools</div></body></html>`);

  try {
    const result = spawnSync(process.execPath, [patch, source, path.dirname(patch)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const html = readFileSync(path.join(htmlDir, 'index.html'), 'utf8');
    assert.match(html, /id="vk-subapp-header"/);
    assert.match(html, /data-vk-pt="Código original"/);
    assert.match(html, /data-vk-pt="Código do Virki"/);
    assert.match(html, /href="\/cyberchef\/LICENSE\.txt"/);
    assert.match(html, /href="\.\/virki-chrome\.css"/);
    assert.match(html, /id="content-wrapper">CyberChef tools/);
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});
