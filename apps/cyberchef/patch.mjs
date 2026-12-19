import fs from 'node:fs';
import path from 'node:path';

const [sourceRootArg = '/app', patchRootArg = path.dirname(new URL(import.meta.url).pathname)] = process.argv.slice(2);
const sourceRoot = path.resolve(sourceRootArg);
const patchRoot = path.resolve(patchRootArg);

function read(file) {
  return fs.readFileSync(path.join(sourceRoot, file), 'utf8');
}

function replaceExactlyOnce(file, source, from, to) {
  const first = source.indexOf(from);
  if (first < 0 || source.indexOf(from, first + from.length) >= 0) {
    throw new Error(`${file}: expected source marker exactly once: ${from}`);
  }
  return `${source.slice(0, first)}${to}${source.slice(first + from.length)}`;
}

const htmlFile = 'src/web/html/index.html';
let html = read(htmlFile);
for (const marker of ['<title>CyberChef</title>', '<div id="banner" class="row">', '<div tabindex="0" id="content-wrapper">']) {
  if (!html.includes(marker)) throw new Error(`${htmlFile}: expected upstream marker missing: ${marker}`);
}
html = replaceExactlyOnce(htmlFile, html, '<title>CyberChef</title>', '<title>CyberChef | Virki OS</title>');
html = replaceExactlyOnce(
  htmlFile,
  html,
  '<link rel="icon" type="image/ico" href="<%- require(\'../static/images/favicon.ico\') %>" />',
  '<link rel="icon" type="image/ico" href="<%- require(\'../static/images/favicon.ico\') %>" />\n        <link rel="stylesheet" href="./virki-chrome.css" />',
);
const header = fs.readFileSync(path.join(patchRoot, 'virki-navbar.html'), 'utf8').trim();
html = replaceExactlyOnce(htmlFile, html, '<body>', `<body>\n        ${header}`);
fs.writeFileSync(path.join(sourceRoot, htmlFile), html);

console.log('Patched pinned CyberChef HTML with Virki chrome and Sora styles.');
