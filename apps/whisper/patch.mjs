import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [siteRootArg = '/site', patchRootArg = path.dirname(fileURLToPath(import.meta.url))] = process.argv.slice(2);
const siteRoot = path.resolve(siteRootArg);
const patchRoot = path.resolve(patchRootArg);
const htmlFile = 'index.html';
let html = fs.readFileSync(path.join(siteRoot, htmlFile), 'utf8');

function replaceExactlyOnce(source, from, to) {
  const first = source.indexOf(from);
  if (first < 0 || source.indexOf(from, first + from.length) >= 0) {
    throw new Error(`${htmlFile}: expected upstream marker exactly once: ${from}`);
  }
  return `${source.slice(0, first)}${to}${source.slice(first + from.length)}`;
}

function removeExactlyOnce(source, pattern, label) {
  const matches = [...source.matchAll(pattern)];
  if (matches.length !== 1) throw new Error(`${htmlFile}: expected ${label} exactly once, found ${matches.length}`);
  const match = matches[0];
  return `${source.slice(0, match.index)}${source.slice(match.index + match[0].length)}`;
}

function localizedText(source, english, portuguese) {
  const escaped = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return replaceExactlyOnce(
    source,
    english,
    `<span data-vk-en="${escaped(english)}" data-vk-pt="${escaped(portuguese)}">${english}</span>`,
  );
}

for (const marker of [
  '<head>',
  '<title>whisper.cpp : WASM example</title>',
  '<body>',
  '<select id="language" name="language">',
  '<b>Minimal <a href="https://github.com/ggerganov/whisper.cpp">whisper.cpp</a> example running fully in the browser</b>',
]) {
  if (!html.includes(marker)) throw new Error(`${htmlFile}: expected upstream marker missing: ${marker}`);
}

html = replaceExactlyOnce(
  html,
  '<head>',
  '<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">',
);
html = replaceExactlyOnce(html, '<title>whisper.cpp : WASM example</title>', '<title>Audio transcription | Virki OS</title>');
html = replaceExactlyOnce(
  html,
  '<b>Minimal <a href="https://github.com/ggerganov/whisper.cpp">whisper.cpp</a> example running fully in the browser</b>',
  '<h1 data-vk-en="Audio transcription" data-vk-pt="Transcrição de áudio">Transcrição de áudio</h1>',
);
const instructionStart = html.indexOf('Usage instructions:<br>');
const moreExamplesStart = html.indexOf('<b>More examples:</b>');
if (
  instructionStart < 0 ||
  html.indexOf('Usage instructions:<br>', instructionStart + 1) >= 0 ||
  moreExamplesStart < instructionStart ||
  html.indexOf('<b>More examples:</b>', moreExamplesStart + 1) >= 0
) {
  throw new Error(`${htmlFile}: expected the upstream instructions block exactly once`);
}
const localizedInstructions = `<div class="vk-whisper-instructions" data-vk-locale="en" lang="en">
<strong>Usage instructions:</strong><br>
<ul>
  <li>Load a ggml model file (you can obtain one from <a href="https://ggml.ggerganov.com/">here</a>, recommended: <b>tiny</b> or <b>base</b>)</li>
  <li>Select audio file to transcribe or record audio from the microphone (sample: <a href="https://whisper.ggerganov.com/jfk.wav">jfk.wav</a>)</li>
  <li>Click on the "Transcribe" button to start the transcription</li>
</ul>
Note that the computation is quite heavy and may take a few seconds to complete.<br>
The transcription results will be displayed in the text area below.<br><br>
<b>Important:</b>
<ul>
  <li>Your browser must support WASM SIMD instructions for this to work.</li>
  <li>Firefox cannot load files larger than 256 MB; use Chrome instead.</li>
</ul>
</div>
<div class="vk-whisper-instructions" data-vk-locale="pt" lang="pt-BR" hidden>
<strong>Instruções de uso:</strong><br>
<ul>
  <li>Carregue um arquivo de modelo ggml (disponível <a href="https://ggml.ggerganov.com/">aqui</a>; recomendado: <b>tiny</b> ou <b>base</b>).</li>
  <li>Selecione um arquivo de áudio para transcrever ou grave pelo microfone (exemplo: <a href="https://whisper.ggerganov.com/jfk.wav">jfk.wav</a>).</li>
  <li>Clique no botão "Transcrever" para iniciar a transcrição.</li>
</ul>
A computação exige bastante e pode levar alguns segundos.<br>
A transcrição aparecerá na área de texto abaixo.<br><br>
<b>Importante:</b>
<ul>
  <li>O navegador precisa oferecer suporte a instruções WASM SIMD.</li>
  <li>O Firefox não consegue carregar arquivos maiores que 256 MB; use o Chrome.</li>
</ul>
</div>`;
html = `${html.slice(0, instructionStart)}${localizedInstructions}\n${html.slice(moreExamplesStart)}`;
html = removeExactlyOnce(html, /<b>More examples:<\/b>[\s\S]*?<hr>/g, 'upstream example navigation');
html = removeExactlyOnce(html, /<div class="cell-version">[\s\S]*?<\/div>/g, 'upstream version footer');

for (const [english, portuguese] of [
  ['Whisper models:', 'Modelos do Whisper:'],
  ['Quantized models:', 'Modelos quantizados:'],
  ['Input:', 'Entrada:'],
  ['Audio file:', 'Arquivo de áudio:'],
  ['Microphone:', 'Microfone:'],
  ['Language:', 'Idioma:'],
  ['Threads:', 'Linhas de execução:'],
]) {
  html = localizedText(html, english, portuguese);
}
html = replaceExactlyOnce(
  html,
  '<label for="file">File</label>',
  '<label for="file-mode" data-vk-en="File" data-vk-pt="Arquivo">File</label>',
);
html = replaceExactlyOnce(
  html,
  '<input type="radio" id="file" name="input" value="file" checked="checked" onchange="changeInput(\'file\')" />',
  '<input type="radio" id="file-mode" name="input" value="file" checked="checked" onchange="changeInput(\'file\')" />',
);
html = replaceExactlyOnce(
  html,
  '<label for="mic">Microphone</label>',
  '<label for="mic" data-vk-en="Microphone" data-vk-pt="Microfone">Microphone</label>',
);
for (const [source, replacement] of [
  ['<button id="start" onclick="startRecording()">Start</button>', '<button id="start" onclick="startRecording()" data-vk-en="Start" data-vk-pt="Iniciar">Start</button>'],
  ['<button id="stop" onclick="stopRecording()" disabled>Stop</button>', '<button id="stop" onclick="stopRecording()" disabled data-vk-en="Stop" data-vk-pt="Parar">Stop</button>'],
  ['<button onclick="onProcess(false);">Transcribe</button>', '<button onclick="onProcess(false);" data-vk-en="Transcribe" data-vk-pt="Transcrever">Transcribe</button>'],
  ['<button onclick="onProcess(true);">Translate</button>', '<button onclick="onProcess(true);" data-vk-en="Translate" data-vk-pt="Traduzir">Translate</button>'],
]) {
  html = replaceExactlyOnce(html, source, replacement);
}
html = replaceExactlyOnce(
  html,
  '<input type="file" id="whisper-file" name="file" onchange="loadFile(event, \'whisper.bin\')" />',
  '<div class="vk-file-picker" data-vk-file-picker="model">\n'
    + '  <input type="file" id="whisper-file" name="file" aria-label="Choose model file" data-vk-en="Choose model file" data-vk-pt="Escolher arquivo de modelo" onchange="loadFile(event, \'whisper.bin\')" />\n'
    + '  <span class="vk-file-picker-button" data-vk-en="Choose model file" data-vk-pt="Escolher arquivo de modelo">Choose model file</span>\n'
    + '  <span class="vk-file-picker-name" data-vk-en="No file chosen" data-vk-pt="Nenhum arquivo selecionado">No file chosen</span>\n'
    + '</div>',
);
html = replaceExactlyOnce(
  html,
  '<input type="file" id="file" name="file" onchange="loadAudio(event)" />',
  '<div class="vk-file-picker" data-vk-file-picker="audio">\n'
    + '  <input type="file" id="whisper-audio-file" name="file" aria-label="Choose audio file" data-vk-en="Choose audio file" data-vk-pt="Escolher arquivo de áudio" onchange="loadAudio(event)" />\n'
    + '  <span class="vk-file-picker-button" data-vk-en="Choose audio file" data-vk-pt="Escolher arquivo de áudio">Choose audio file</span>\n'
    + '  <span class="vk-file-picker-name" data-vk-en="No file chosen" data-vk-pt="Nenhum arquivo selecionado">No file chosen</span>\n'
    + '</div>',
);

const navbar = fs.readFileSync(path.join(patchRoot, 'virki-navbar.html'), 'utf8').trim();
const stylesheet = '<link rel="stylesheet" href="/whisper/virki-chrome.css">';
html = replaceExactlyOnce(html, '</head>', `${stylesheet}\n</head>`);
html = replaceExactlyOnce(html, '<body>', `<body>\n${navbar}`);
const footer = fs.readFileSync(path.join(patchRoot, 'virki-footer.html'), 'utf8').trim();
html = replaceExactlyOnce(
  html,
  '</body>',
  `${footer}\n<script defer src="/whisper/virki-chrome.js"></script>\n</body>`,
);
fs.writeFileSync(path.join(siteRoot, htmlFile), html);

const fontsRoot = path.join(siteRoot, 'fonts');
fs.mkdirSync(fontsRoot, { recursive: true });
for (const filename of [
  'sora-latin-400-normal.woff2',
  'sora-latin-500-normal.woff2',
  'sora-latin-600-normal.woff2',
  'sora-latin-700-normal.woff2',
  'SORA-OFL.txt',
]) {
  fs.copyFileSync(path.join(patchRoot, 'assets', filename), path.join(fontsRoot, filename));
}
fs.copyFileSync(path.join(patchRoot, 'virki-chrome.css'), path.join(siteRoot, 'virki-chrome.css'));
fs.copyFileSync(path.join(patchRoot, 'virki-chrome.js'), path.join(siteRoot, 'virki-chrome.js'));
console.log('Patched whisper.cpp with Virki chrome and local attribution links.');
