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

for (const marker of [
  '<title>whisper.cpp : WASM example</title>',
  '<body>',
  '<select id="language" name="language">',
  '<b>Minimal <a href="https://github.com/ggerganov/whisper.cpp">whisper.cpp</a> example running fully in the browser</b>',
]) {
  if (!html.includes(marker)) throw new Error(`${htmlFile}: expected upstream marker missing: ${marker}`);
}

html = replaceExactlyOnce(html, '<title>whisper.cpp : WASM example</title>', '<title>Audio transcription | Virki OS</title>');
html = replaceExactlyOnce(
  html,
  '<b>Minimal <a href="https://github.com/ggerganov/whisper.cpp">whisper.cpp</a> example running fully in the browser</b>',
  '<h1 id="vk-subapp-current-tool" data-vk-en="Audio transcription" data-vk-pt="Transcrição de áudio">Transcrição de áudio</h1>',
);
html = removeExactlyOnce(html, /<b>More examples:<\/b>[\s\S]*?<hr>/g, 'upstream example navigation');
html = removeExactlyOnce(html, /<div class="cell-version">[\s\S]*?<\/div>/g, 'upstream version footer');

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
