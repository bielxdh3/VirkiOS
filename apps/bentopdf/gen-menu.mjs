// Gera app/src/external-tools/bentopdf.json a partir de src/js/config/tools.ts do BentoPDF no SHA fixado.
// Uso: node apps/bentopdf/gen-menu.mjs <pasta-do-bentopdf> [saida.json]
import fs from 'node:fs';

const [src, out = new URL('../../app/src/external-tools/bentopdf.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')] = process.argv.slice(2);
if (!src) throw new Error('uso: node gen-menu.mjs <pasta-do-bentopdf> [saida.json]');

// Fora da matriz (docs/matriz-capacidades.md, 118 do upstream - 112): o it-tools cobre melhor.
// edit-pdf-text came back (issue #57): it runs in the browser with PDFium WASM (src/js/logic/edit-pdf-text-page.ts imports ../editcore).
const EXCLUDE = new Set(['extract-pages', 'protect-pdf', 'unlock-pdf', 'pdf-to-text', 'timestamp-pdf']);
// Trocadas: a ferramenta do it-tools some do menu (docs/pdf-it-tools-vs-bentopdf.md).
const REPLACES = {
  'merge-pdf': '/pdf-concat',
  'compress-pdf': '/pdf-compressor',
  'linearize-pdf': '/pdf-linearize',
  'validate-signature-pdf': '/pdf-signature-checker',
};

const ts = fs.readFileSync(`${src}/src/js/config/tools.ts`, 'utf8').replace(/import\.meta\.env\.BASE_URL \+ /g, '');
const body = ts.slice(ts.indexOf('const baseCategories'), ts.indexOf('const getToolIdFromHref')).replace('const baseCategories =', 'return ');
const categories = new Function(body)();

const seen = new Map();
for (const { tools } of categories) {
  for (const t of tools) {
    const id = t.href.replace(/\.html$/, '');
    if (!EXCLUDE.has(id) && !seen.has(id)) seen.set(id, t);
  }
}

const tools = [...seen].map(([id, t]) => ({
  name: t.name,
  description: t.subtitle,
  path: `/pdf/${id}`,
  keywords: [...new Set(['pdf', 'bentopdf', ...t.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)])],
  category: 'PDF',
  ...(REPLACES[id] ? { replaces: REPLACES[id] } : {}),
}));

fs.writeFileSync(out, `${JSON.stringify({ prefix: '/pdf/', tools }, null, 2)}\n`);
console.log(`${tools.length} ferramentas -> ${out}`);
