import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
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
Usage instructions:<br>
<ul>
<li>Load a ggml model file (you can obtain one from <a href="https://ggml.ggerganov.com/">here</a>, recommended: <b>tiny</b> or <b>base</b>)</li>
<li>Select audio file to transcribe or record audio from the microphone (sample: <a href="https://whisper.ggerganov.com/jfk.wav">jfk.wav</a>)</li>
<li>Click on the "Transcribe" button to start the transcription</li>
</ul>
Note that the computation is quite heavy and may take a few seconds to complete.<br>
The transcription results will be displayed in the text area below.<br><br>
<b>Important:</b>
<ul>
<li>your browser must support WASM SIMD instructions for this to work</li>
<li>Firefox cannot load files larger than 256 MB - use Chrome instead</li>
</ul>
<b>More examples:</b><a href="bench.wasm/">bench</a><hr>
<div id="model">Whisper models: <span id="model-whisper-status"></span><br><br>
<input type="file" id="whisper-file" name="file" onchange="loadFile(event, 'whisper.bin')" />
Quantized models:<br><br></div>
<div id="input">Input:
<input type="radio" id="file" name="input" value="file" checked="checked" onchange="changeInput('file')" /> <label for="file">File</label>
<input type="radio" id="mic" name="input" value="mic" onchange="changeInput('mic')" /> <label for="mic">Microphone</label>
</div>
<div id="input_file">Audio file: <input type="file" id="file" name="file" onchange="loadAudio(event)" /></div>
<div id="input_mic">Microphone:
<button id="start" onclick="startRecording()">Start</button>
<button id="stop" onclick="stopRecording()" disabled>Stop</button>
</div>
<table><tr><td>Language: <select id="language" name="language"><option value="pt">Portuguese</option></select></td>
<td>Threads: <input type="range" id="threads" /></td>
<td><button onclick="onProcess(false);">Transcribe</button></td>
<td><button onclick="onProcess(true);">Translate</button></td></tr></table>
<textarea id="output"></textarea>
<div class="cell-version"><a href="https://github.com/ggml-org/whisper.cpp">Source Code</a></div>
</div></body></html>`);

  try {
    const result = spawnSync(process.execPath, [patch, site, path.dirname(patch)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const html = readFileSync(path.join(site, 'index.html'), 'utf8');
    assert.match(html, /<head>\s*<meta charset="UTF-8">/i, 'localized Whisper text must declare UTF-8 near the start of head');
    assert.match(html, /vk-subapp-topbar/);
    const header = html.match(/<header id="vk-subapp-header"[\s\S]*?<\/header>/)?.[0] ?? '';
    assert.match(header, /<h2 id="vk-subapp-current-tool"/, 'the screenshot title locator should target the Virki top bar');
    assert.equal((html.match(/id="vk-subapp-current-tool"/g) ?? []).length, 1, 'the Virki tool title id should be unique');
    assert.match(html, /Virki OS/);
    assert.match(html, /Código original/);
    assert.match(html, /Código do Virki/);
    assert.match(html, /LICENSE/);
    assert.doesNotMatch(html, /whisper\.cpp : WASM example|More examples:|cell-version|Source Code/);
    assert.match(html, /id="language"/);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
    assert.match(html, /onProcess\(false\)/);
    assert.match(html, /data-vk-file-picker="model"[\s\S]*?data-vk-en="Choose model file" data-vk-pt="Escolher arquivo de modelo"/);
    assert.match(html, /data-vk-file-picker="audio"[\s\S]*?data-vk-en="Choose audio file" data-vk-pt="Escolher arquivo de áudio"/);
    assert.match(html, /data-vk-en="No file chosen" data-vk-pt="Nenhum arquivo selecionado"/);
    assert.match(html, /id="whisper-audio-file"/);
    assert.match(html, /id="file-mode"/);
    assert.equal((html.match(/id="file"/g) ?? []).length, 0, 'file chooser and input mode IDs should not collide');
    for (const [english, portuguese] of [
      ['Start', 'Iniciar'],
      ['Stop', 'Parar'],
      ['Transcribe', 'Transcrever'],
      ['Translate', 'Traduzir'],
      ['Whisper models:', 'Modelos do Whisper:'],
      ['Quantized models:', 'Modelos quantizados:'],
      ['Input:', 'Entrada:'],
      ['Audio file:', 'Arquivo de áudio:'],
      ['Microphone:', 'Microfone:'],
      ['Language:', 'Idioma:'],
      ['Threads:', 'Linhas de execução:'],
      ['File', 'Arquivo'],
      ['Microphone', 'Microfone'],
    ]) {
      assert.ok(html.includes(`data-vk-en="${english}" data-vk-pt="${portuguese}"`), `localizes ${english}`);
    }
    assert.match(html, /data-vk-locale="en"/);
    assert.match(html, /data-vk-locale="pt"[^>]*hidden/);
    assert.match(html, /Instruções de uso/);
    assert.match(html, /Firefox não consegue carregar arquivos maiores que 256 MB/);
    const css = readFileSync(path.join(site, 'virki-chrome.css'), 'utf8');
    assert.ok(css.includes('.vk-subapp-topbar'));
    assert.match(css, /grid-template-areas:[\s\S]*?"back title"[\s\S]*?"links links"/);
    assert.match(css, /\.vk-file-picker\s+input\[type="file"\][\s\S]*?opacity:\s*0/);
    assert.match(css, /\.vk-file-picker\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
    assert.match(css, /\.vk-file-picker\s+input\[type="file"\]:focus-visible\s*\+/);
    const chrome = readFileSync(path.join(site, 'virki-chrome.js'), 'utf8');
    assert.ok(chrome.includes('locale'));
    assert.match(chrome, /picker\.hidden = window\.getComputedStyle\(input\)\.display === 'none'/);
    assert.match(chrome, /pickerObserver\.observe\(input, \{ attributes: true, attributeFilter: \['style', 'class', 'hidden'\] \}\)/);
    for (const locale of ['pt', 'en']) {
      const translated = locale === 'pt' ? 'Transcrever' : 'Transcribe';
      const languageOptions = [
        { value: 'en', textContent: 'English' },
        { value: 'fr', textContent: 'French' },
      ];
      const localizedElements = [{
        getAttribute: (name) => ({ 'data-vk-en': 'Transcribe', 'data-vk-pt': 'Transcrever' })[name],
        textContent: 'Transcribe',
        matches: () => false,
      }];
      const backLabel = {
        getAttribute: (name) => ({ 'data-vk-en': 'Back to Virki', 'data-vk-pt': 'Voltar ao Virki' })[name] ?? null,
        textContent: 'Voltar ao Virki',
        matches: () => false,
      };
      localizedElements.push(backLabel);
      const backLink = {
        attributes: { 'aria-label': 'Voltar ao Virki' },
        querySelector: (selector) => selector === '[data-vk-en][data-vk-pt]' ? backLabel : null,
        getAttribute(name) { return this.attributes[name] ?? null; },
        setAttribute(name, value) { this.attributes[name] = value; },
      };
      const blocks = ['en', 'pt'].map((blockLocale) => ({
        locale: blockLocale,
        hidden: blockLocale !== 'en',
        getAttribute: () => blockLocale,
        setAttribute() {},
      }));
      const doc = {
        documentElement: { lang: 'en-us' },
        title: '',
        querySelectorAll(selector) {
          if (selector === '[data-vk-en][data-vk-pt]') return localizedElements;
          if (selector === '[data-vk-locale]') return blocks;
          if (selector === '#language option') return languageOptions;
          return [];
        },
        querySelector(selector) {
          if (selector === '#vk-subapp-header .vk-subapp-back') return backLink;
          if (selector === '.vk-subapp-current-tool') return { textContent: 'Audio transcription' };
          return null;
        },
      };
      runInNewContext(chrome, {
        document: doc,
        localStorage: { getItem: () => locale },
        navigator: { language: 'en-US' },
        Intl,
      });
      assert.equal(doc.documentElement.lang, locale === 'pt' ? 'pt-BR' : 'en');
      assert.equal(doc.title, 'Audio transcription | Virki OS');
      assert.equal(localizedElements[0].textContent, translated);
      assert.equal(backLink.getAttribute('aria-label'), locale === 'pt' ? 'Voltar ao Virki' : 'Back to Virki');
      assert.equal(backLabel.textContent, locale === 'pt' ? 'Voltar ao Virki' : 'Back to Virki');
      assert.equal(blocks.find((block) => block.locale === locale).hidden, false);
      assert.equal(blocks.find((block) => block.locale !== locale).hidden, true);
      if (locale === 'pt') {
        const languageNames = new Intl.DisplayNames(['pt-BR'], { type: 'language' });
        assert.deepEqual(languageOptions.map(({ textContent }) => textContent), [
          languageNames.of('en'),
          languageNames.of('fr'),
        ]);
      } else {
        assert.deepEqual(languageOptions.map(({ textContent }) => textContent), ['English', 'French']);
      }
    }
    assert.ok(readFileSync(path.join(site, 'fonts', 'SORA-OFL.txt'), 'utf8').includes('SIL OPEN FONT LICENSE'));
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});
