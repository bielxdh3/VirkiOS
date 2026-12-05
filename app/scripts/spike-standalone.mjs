// SPIKE (temporary, removed in Task 4): builds a self-contained HTML for one tool from dist/.
// Usage: node scripts/spike-standalone.mjs [toolDir:/route ...]   (needs `vite build --manifest`)
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';

const dist = join(import.meta.dirname, '..', 'dist');
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
const byFile = new Map(Object.values(manifest).map((c) => [c.file, c]));
const indexHtml = readFileSync(join(dist, 'index.html'), 'utf8');

const MIME = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png' };
const b64 = (buf) => Buffer.from(buf).toString('base64');
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

const entryFile = indexHtml.match(/<script[^>]+type="module"[^>]+src="\.?\/?([^"]+)"/)[1];

// Dynamic imports the app awaits at startup (top-level await in tools/index.ts): must ship with the entry closure.
const STARTUP_DYNAMIC = /\/(tools-settings|VueMarkdown)-[\w-]+\.js$/;

function closure(rootFile, followDynamicFromRoot, boundary = new Set()) {
  const seen = new Set();
  const walk = (file, dyn) => {
    if (seen.has(file) || boundary.has(file)) return;
    seen.add(file);
    const c = byFile.get(file);
    if (!c) return;
    for (const k of c.imports ?? []) walk(manifest[k].file, dyn);
    for (const k of c.dynamicImports ?? []) if (dyn || STARTUP_DYNAMIC.test(manifest[k].file)) walk(manifest[k].file, dyn);
  };
  walk(rootFile, followDynamicFromRoot);
  return seen;
}

function cssOf(files) {
  const out = new Set();
  for (const f of files) for (const css of byFile.get(f)?.css ?? []) out.add(css);
  return out;
}

// Keep only the woff2 source of each @font-face (every browser that can run this app reads it) and only the
// latin / latin-ext subsets: the rest (cyrillic, greek, vietnamese) are ~90% of the font weight and unused in pt-BR.
function slimFonts(css) {
  return css.replace(/@font-face\s*\{[^}]*\}/g, (block) => {
    if (/(cyrillic|greek|vietnamese)/.test(block)) return '';
    const woff2 = block.match(/url\(\s*["']?([^)"']+\.woff2)["']?\s*\)\s*format\(["']woff2["']\)/);
    if (!woff2) return block;
    return block.replace(/src:[^;}]*/, `src:url(${woff2[1]}) format("woff2")`);
  });
}

function inlineCssUrls(css, cssFile) {
  css = slimFonts(css);
  return css.replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/g, (m, _q, url) => {
    if (/^(data:|#|https?:)/.test(url)) return m;
    const path = join(dirname(join(dist, cssFile)), url.split(/[?#]/)[0]);
    if (!existsSync(path)) {
      console.warn('  css asset not found:', url);
      return m;
    }
    return `url(data:${MIME[extname(path)] ?? 'application/octet-stream'};base64,${b64(readFileSync(path))})`;
  });
}

function build(toolSrc, route, outName) {
  const toolChunk = Object.values(manifest).find((c) => c.src === toolSrc);
  if (!toolChunk) throw new Error(`no manifest entry for ${toolSrc}`);

  // Entry: static closure only (its dynamic imports are every tool + locale -> would be the whole app).
  // Tool chunk: static + dynamic, recursively.
  // Shared chunks already in the entry closure are a boundary: their own dynamic imports (the ~30 locales...) stay out.
  const entryClosure = closure(entryFile, false);
  const files = new Set([...entryClosure, ...closure(toolChunk.file, true, entryClosure)]);
  const jsFiles = [...files].filter((f) => f.endsWith('.js'));
  const allChunkNames = new Map(); // basename -> file, for every chunk in dist (so unmapped ones are rewritten too)
  for (const c of Object.values(manifest)) if (c.file.endsWith('.js')) allChunkNames.set(c.file.split('/').pop(), c.file);

  const css = new Set(cssOf(files));
  const importMap = { imports: {} };
  const warnings = [];

  for (const file of jsFiles) {
    let code = readFileSync(join(dist, file), 'utf8');
    // Every inter-chunk specifier -> vk:<basename>
    code = code.replace(/(["'`])(?:\.\.?\/)+(?:assets\/)?([\w.\-@]+\.js)\1/g, (m, q, name) =>
      allChunkNames.has(name) ? `${q}vk:${name}${q}` : m,
    );
    // Vite's preload helper resolves deps against import.meta.url (a data: URL here -> `new URL` throws).
    // Neutralise: make the dep list empty so no <link rel=modulepreload>/<link rel=stylesheet> is created.
    code = code.replace(/m\.f\|\|\(m\.f=\[[^\]]*\]\)/g, 'm.f||(m.f=[])');
    // ...and switch the helper's whole preload branch off: the chunks are all in the import map already.
    if (/preload-helper/.test(file)) {
      const patched = code.replace(/if\((\w+)&&\1\.length>0\)\{/, 'if(false){');
      if (patched === code) warnings.push(`${file}: preload branch NOT patched`);
      code = patched;
    }
    // import.meta.url of a data: module is itself a data: URL, which can't be a `new URL(rel, base)` base (throws).
    // Give it a harmless fake file: base; anything that really fetches through it can only fail (reported below).
    const left = code.match(/import\.meta\.url/g);
    if (left) warnings.push(`${file}: ${left.length}x import.meta.url`);
    code = code.replace(/import\.meta\.url/g, JSON.stringify(`file:///virki-standalone/${file}`));
    importMap.imports[`vk:${file.split('/').pop()}`] = `data:text/javascript;base64,${b64(code)}`;
  }

  const cssText = [...css]
    .map((f) => inlineCssUrls(readFileSync(join(dist, f), 'utf8'), f))
    .join('\n')
    // never let a stray </style> end the block
    .replace(/<\/style/gi, '<\\/style');

  const entryKey = `vk:${entryFile.split('/').pop()}`;
  const head = indexHtml
    .match(/<head>([\s\S]*?)<\/head>/)[1]
    // network-dependent / base-dependent bits of the app shell
    .replace(/\s*<base[^>]*>/g, '')
    .replace(/\s*<link[^>]*>/g, '')
    .replace(/\s*<script[^>]*type="module"[^>]*><\/script>/g, '');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
  <head>${head}
    <style>${cssText}</style>
    <script>window.__VIRKI_STANDALONE__=${JSON.stringify(route)}</script>
    <script type="importmap">${JSON.stringify(importMap)}</script>
  </head>
  <body>
    <div id="app"></div>
    <script type="module">import ${JSON.stringify(entryKey)};</script>
  </body>
</html>
`;
  const out = join(dist, outName);
  writeFileSync(out, html);
  console.log(`${outName}: ${kb(statSync(out).size)}  (chunks: ${jsFiles.length}, css: ${css.size})`);
  for (const w of warnings) console.log('  warn:', w);
  return out;
}

const targets = process.argv.slice(2).length
  ? process.argv.slice(2).map((a) => a.split(':'))
  : [
      ['src/tools/json-viewer/json-viewer.vue', '/json-prettify', 'json-prettify.html'],
      ['src/tools/base64-string-converter/base64-string-converter.vue', '/base64-string-converter', 'base64-string-converter.html'],
    ];
for (const [src, route, out] of targets) build(src, route, out);
