// Patches minimos no OmniTools (SHA fixado) para servir em /omni/ e sem CDN em runtime.
// Cada troca exige que o trecho exista exatamente uma vez: se o upstream mudar, o build falha em vez de ignorar.
// Uso (cwd = fonte do OmniTools): node patch.mjs <commit-curto>
import fs from 'node:fs';

const [commit] = process.argv.slice(2);
if (!commit) throw new Error('uso: node patch.mjs <commit-curto>');

const patches = {
  // base path (BASE_URL do Vite = /omni/); sem .git no build, o hash do commit vem do argumento
  'vite.config.ts': [
    ['export default defineConfig({', "export default defineConfig({\n  base: process.env.BASE_URL || '/',"],
    ["execSync('git rev-parse --short HEAD').toString().trim()", JSON.stringify(commit)],
  ],
  // o router precisa do mesmo prefixo
  'src/components/App.tsx': [
    ['<BrowserRouter>', "<BrowserRouter basename={import.meta.env.BASE_URL.replace(/[/]$/, '')}>"],
  ],
  // arquivos publicos referenciados por caminho absoluto
  'src/i18n/index.ts': [
    ["loadPath: '/locales/{{lng}}/{{ns}}.json'", 'loadPath: `${import.meta.env.BASE_URL}locales/{{lng}}/{{ns}}.json`'],
  ],
  'src/pages/home/index.tsx': [
    ['url(/assets/${', 'url(${import.meta.env.BASE_URL}assets/${'],
  ],
  // CDNs fixos no codigo -> assets locais (baixados no Dockerfile para /omni/wasm/)
  'src/lib/ffmpeg.ts': [
    ['`https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`', '`${import.meta.env.BASE_URL}wasm/ffmpeg`'],
  ],
  'src/lib/ghostscript/gs-worker.js': [
    ["'https://cdn-wasm.b-cdn.net/gs-worker.wasm'", "import.meta.env.BASE_URL + 'wasm/gs-worker.wasm'"],
  ],
  // browser-image-compression com Web Worker importa a propria lib do jsDelivr (libURL); precisa ser URL absoluta (worker blob:)
  'src/pages/tools/image/generic/compress/service.ts': [
    ['useWebWorker: true,', "useWebWorker: true,\n      libURL: new URL(import.meta.env.BASE_URL + 'wasm/browser-image-compression.js', window.location.origin).href,"],
  ],
  'src/pages/tools/pdf/form-pdf/index.tsx': [
    ["'//cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'", "import.meta.env.BASE_URL + 'wasm/pdf.worker.min.js'"],
  ],
};

for (const [file, edits] of Object.entries(patches)) {
  let text = fs.readFileSync(file, 'utf8');
  for (const [from, to] of edits) {
    const parts = text.split(from);
    if (parts.length !== 2) throw new Error(`${file}: trecho esperado ${parts.length - 1}x (devia ser 1): ${from}`);
    text = parts.join(to);
  }
  fs.writeFileSync(file, text);
  console.log(`patched ${file}`);
}
