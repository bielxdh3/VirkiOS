// Gera app/src/external-tools/omnitools.json a partir das meta.ts do OmniTools no SHA fixado.
// Uso: node apps/omnitools/gen-menu.mjs <pasta-do-omni-tools> [saida.json]
import fs from 'node:fs';
import path from 'node:path';

const [src, out = new URL('../../app/src/external-tools/omnitools.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')] = process.argv.slice(2);
if (!src) throw new Error('uso: node gen-menu.mjs <pasta-do-omni-tools> [saida.json]');

// As 67 da matriz (docs/matriz-capacidades.md, "OmniTools (67)"): `<categoria>/<path>` da rota do OmniTools -> categoria do it-tools.
// As outras (~63) ja existem no it-tools ou no BentoPDF.
const MENU = {
  Data: [ // CSV (10)
    'csv/change-csv-separator', 'csv/csv-rows-to-columns', 'csv/csv-to-tsv', 'csv/csv-to-xml', 'csv/csv-to-yaml',
    'csv/find-incomplete-csv-records', 'csv/insert-csv-columns', 'csv/swap-csv-columns', 'csv/transpose-csv', 'csv/tsv-to-json',
  ],
  Converters: [ // conversores (2), audio (5), video (12: 10 + 2 de GIF)
    'converters/audio-converter', 'converters/video-to-gif',
    'audio/change-speed', 'audio/extract-audio', 'audio/loop', 'audio/merge-audio', 'audio/trim',
    'video/add-audio', 'video/change-speed', 'video/compress', 'video/crop-video', 'video/flip', 'gif/change-speed',
    'gif/images-to-gif', 'video/loop', 'video/merge-video', 'video/resize', 'video/rotate', 'video/trim',
  ],
  Maths: ['number/arithmetic-sequence', 'number/generate', 'number/number-to-words', 'number/sum'], // numero (4)
  PDF: ['pdf/pdf-to-epub'],
  Text: [ // listas (8) e texto (15)
    'list/duplicate', 'list/find-most-popular', 'list/chunk', 'list/rotate', 'list/shuffle', 'list/truncate', 'list/unwrap', 'list/wrap',
    'string/censor', 'string/create-palindrome', 'string/email-extractor', 'string/extract-substring', 'string/hidden-character-detector',
    'string/join', 'string/palindrome', 'string/randomize-case', 'string/repeat', 'string/reverse', 'string/rot13', 'string/rotate',
    'string/split', 'string/table-text-converter', 'string/truncate',
  ],
  Images: [ // imagem (7)
    'image-generic/change-colors', 'image-generic/change-opacity', 'image-generic/compress', 'image-generic/create-transparent',
    'image-generic/editor', 'image-generic/rotate', 'image-generic/split-to-pages',
  ],
  Datetime: ['time/check-leap-years', 'time/discord-timestamp', 'time/truncate-clock-time'], // tempo (3)
};

const metaFiles = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/^meta\.tsx?$/.test(e.name)) metaFiles.push(p);
  }
};
walk(path.join(src, 'src/pages/tools'));

const locales = {};
const translate = (key) => {
  const [ns, ...rest] = key.split(':');
  locales[ns] ??= JSON.parse(fs.readFileSync(path.join(src, `public/locales/en/${ns}.json`), 'utf8'));
  const value = rest.join(':').split('.').reduce((o, k) => o?.[k], locales[ns]);
  if (typeof value !== 'string') throw new Error(`chave i18n sem texto: ${key}`);
  return value;
};

const byRoute = new Map();
for (const file of metaFiles) {
  const ts = fs.readFileSync(file, 'utf8');
  const category = ts.match(/defineTool\(\s*'([^']+)'/)?.[1];
  const toolPath = ts.match(/^\s*path:\s*'([^']+)'/m)?.[1];
  if (!category || !toolPath) continue;
  const key = (k) => ts.match(new RegExp(`${k}:\\s*'([^']+)'`))?.[1];
  const keywords = [...(ts.match(/keywords:\s*\[([^\]]*)\]/)?.[1].matchAll(/'([^']+)'/g) ?? [])].map((m) => m[1]);
  byRoute.set(`${category}/${toolPath}`, { name: key('name'), description: key('shortDescription'), keywords, file });
}

const tools = [];
for (const [category, routes] of Object.entries(MENU)) {
  for (const route of routes) {
    const t = byRoute.get(route);
    if (!t) throw new Error(`rota nao encontrada no OmniTools: ${route}`);
    if (!(t.name && t.description)) throw new Error(`meta sem name/description: ${route} (${t.file})`);
    const name = translate(t.name);
    tools.push({
      name,
      description: translate(t.description),
      path: `/omni/${route}`,
      keywords: [...new Set(['omnitools', ...t.keywords.map((k) => k.toLowerCase()), ...name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)])],
      category,
    });
  }
}

fs.writeFileSync(out, `${JSON.stringify({ prefix: '/omni/', tools }, null, 2)}\n`);
console.log(`${tools.length} ferramentas -> ${out}`);
