import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));

test('Whisper build patch removes upstream chrome and preserves the transcription controls', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'virki-whisper-patch-'));
  const site = path.join(root, 'site');
  mkdirSync(site);
  writeFileSync(path.join(site, 'index.html'), `<!doctype html>
<html lang="en-us"><head><title>whisper.cpp : WASM example</title></head>
<body><div id="main-container">
<b>Minimal <a href="https://github.com/ggerganov/whisper.cpp">whisper.cpp</a> example running fully in the browser</b>
<b>More examples:</b><a href="bench.wasm/">bench</a><hr>
<select id="language" name="language"><option value="pt">Portuguese</option></select>
<button onclick="onProcess(false);">Transcribe</button>
<div class="cell-version"><a href="https://github.com/ggml-org/whisper.cpp">Source Code</a></div>
</div></body></html>`);

  try {
    const result = spawnSync(process.execPath, [patch, site, path.dirname(patch)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const html = readFileSync(path.join(site, 'index.html'), 'utf8');
    assert.match(html, /vk-subapp-topbar/);
    assert.match(html, /Virki OS/);
    assert.match(html, /Código original/);
    assert.match(html, /Código do Virki/);
    assert.match(html, /LICENSE/);
    assert.doesNotMatch(html, /whisper\.cpp : WASM example|More examples:|cell-version|Source Code/);
    assert.match(html, /id="language"/);
    assert.match(html, /onProcess\(false\)/);
    assert.ok(readFileSync(path.join(site, 'virki-chrome.css'), 'utf8').includes('.vk-subapp-topbar'));
    assert.ok(readFileSync(path.join(site, 'virki-chrome.js'), 'utf8').includes('locale'));
    assert.ok(readFileSync(path.join(site, 'fonts', 'SORA-OFL.txt'), 'utf8').includes('SIL OPEN FONT LICENSE'));
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});
