import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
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
    const css = readFileSync(new URL('./virki-chrome.css', import.meta.url), 'utf8');
    assert.match(css, /@media \(max-width: 640px\)[\s\S]*grid-template-areas:[\s\S]*"back title"[\s\S]*"links links"/);
    assert.match(css, /#content-wrapper\s*\{[^}]*position:\s*relative !important;[^}]*flex:\s*1 1 0;/);
    assert.match(css, /#workspace-wrapper\s*\{[^}]*top:\s*0 !important;/);
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CyberChef chrome sets its document title once instead of feeding the mutation observer', () => {
  const chrome = readFileSync(new URL('./virki-chrome.js', import.meta.url), 'utf8');
  let title = '';
  let titleWrites = 0;
  let observedCallback;
  const document = {
    documentElement: { lang: 'en' },
    querySelectorAll: () => [],
  };
  Object.defineProperty(document, 'title', {
    get: () => title,
    set: (value) => {
      title = value;
      titleWrites += 1;
    },
  });

  class MockMutationObserver {
    constructor(callback) {
      observedCallback = callback;
    }
    observe() {}
  }

  runInNewContext(chrome, {
    document,
    window: {
      localStorage: { getItem: () => 'en' },
      navigator: { language: 'en-US' },
    },
    MutationObserver: MockMutationObserver,
  });

  assert.equal(titleWrites, 1);
  observedCallback();
  assert.equal(titleWrites, 1);
});
