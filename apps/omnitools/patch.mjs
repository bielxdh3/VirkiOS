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
  // o router precisa do mesmo prefixo e recebe o cabecalho do portal
  'src/components/App.tsx': [
    ["import Navbar from './Navbar';\n", ''],
    ["import Loading from './Loading';", "import Loading from './Loading';\nimport VirkiHeader from './VirkiHeader';"],
    ["const [mode, setMode] = useState<Mode>(", "const [mode] = useState<Mode>("],
    ['<BrowserRouter>', "<BrowserRouter basename={import.meta.env.BASE_URL.replace(/[/]$/, '')}>"],
    [
      `                <Navbar
                  mode={mode}
                  onChangeMode={() => {
                    setMode((prev) => nextMode(prev));
                    localStorage.setItem('theme', nextMode(mode));
                  }}
                />`,
      '                <VirkiHeader />',
    ],
    [
      "function nextMode(mode: Mode): Mode {\n  return mode === 'light' ? 'dark' : mode === 'dark' ? 'system' : 'light';\n}\n",
      '',
    ],
  ],
  'src/components/ToolHeader.tsx': [
    ["import ToolBreadcrumb from './ToolBreadcrumb';\n", ''],
    ["import { capitalizeFirstLetter } from '../utils/string';\n", ''],
    ["import { getToolsByCategory } from '@tools/index';\n", ''],
    ['  type: string;\n', ''],
    ['  type,\n', ''],
    [
      `      <ToolBreadcrumb
        items={[
          { title: 'All tools', link: '/' },
          {
            title: getToolsByCategory([], t).find(
              (category) => category.type === type
            )!.rawTitle,
            link: '/categories/' + type
          },
          { title }
        ]}
      />`,
      '',
    ],
    [
      `function ToolLinks() {
  const { t } = useTranslation();`,
      `function ToolLinks() {
  const { t, i18n } = useTranslation();`,
    ],
    ['            Use This Tool', `            {i18n.language.toLowerCase().startsWith('pt') ? 'Usar esta ferramenta' : 'Use This Tool'}`],
  ],
  'src/components/ToolLayout.tsx': [
    ["import Separator from './Separator';\n", ''],
    ["import AllTools from './allTools/AllTools';\n", ''],
    ["import { getToolsByCategory } from '@tools/index';\n", ''],
    [
      `import {
  capitalizeFirstLetter,
  getI18nNamespaceFromToolCategory
} from '../utils/string';`,
      "import { getI18nNamespaceFromToolCategory } from '../utils/string';",
    ],
    [
      `  const otherCategoryTools =
    getToolsByCategory([], t)
      .find((category) => category.type === type)
      ?.tools.filter((tool) => t(tool.name) !== toolTitle)
      .map((tool) => ({
        title: tool.name,
        description: tool.shortDescription,
        link: '/' + tool.path,
        icon: tool.icon
      })) ?? [];

`,
      '',
    ],
    ['          type={type}\n', ''],
    [
      `        <Separator backgroundColor="#5581b5" margin="50px" />
        <AllTools
          title={t('translation:toolLayout.allToolsTitle', '', {
            type: capitalizeFirstLetter(
              getToolsByCategory([], t).find(
                (category) => category.type === type
              )!.title
            )
          })}
          toolCards={otherCategoryTools}
        />
`,
      '',
    ],
  ],
  // arquivos publicos referenciados por caminho absoluto
  'src/i18n/index.ts': [
    [
      'i18n\n  .use(Backend)',
      `if (typeof window !== 'undefined') try {
  const portalLanguage = window.localStorage.getItem('locale')?.toLowerCase();
  if (portalLanguage?.startsWith('pt')) window.localStorage.setItem('lang', 'pt');
  else if (portalLanguage?.startsWith('en')) window.localStorage.setItem('lang', 'en');
  else if (!window.localStorage.getItem('lang')) {
    const browserLanguage = window.navigator.language?.toLowerCase();
    if (browserLanguage?.startsWith('pt')) window.localStorage.setItem('lang', 'pt');
    else if (browserLanguage?.startsWith('en')) window.localStorage.setItem('lang', 'en');
  }
} catch {
  // Keep browser-language detection when local storage is unavailable.
}
i18n
  .use(Backend)`,
    ],
    ["loadPath: '/locales/{{lng}}/{{ns}}.json'", 'loadPath: `${import.meta.env.BASE_URL}locales/{{lng}}/{{ns}}.json`'],
  ],
  'src/pages/home/index.tsx': [
    ['url(/assets/${', 'url(${import.meta.env.BASE_URL}assets/${'],
  ],
  'src/pages/tools/string/hidden-character-detector/index.tsx': [
    [
      "import ToolTextResult from '@components/result/ToolTextResult';\n",
      "import ToolTextResult from '@components/result/ToolTextResult';\nimport CheckboxWithDesc from '@components/options/CheckboxWithDesc';\nimport { GetGroupsType } from '@components/options/ToolOptions';\n",
    ],
    [
      '  return (\n    <ToolContent\n      title={title}\n      inputComponent={',
      `  const getGroups: GetGroupsType<InitialValuesType> = ({ values, updateField }) => [
    {
      title: t('hiddenCharacterDetector.analysisOptions'),
      component: (
        <Box>
          <CheckboxWithDesc
            checked={values.showUnicodeCodes}
            onChange={(checked) => updateField('showUnicodeCodes', checked)}
            title={t('hiddenCharacterDetector.unicode')}
          />
          <CheckboxWithDesc
            checked={values.highlightRTL}
            onChange={(checked) => updateField('highlightRTL', checked)}
            title={t('hiddenCharacterDetector.rtlOverride')}
          />
          <CheckboxWithDesc
            checked={values.showInvisibleChars}
            onChange={(checked) => updateField('showInvisibleChars', checked)}
            title={t('hiddenCharacterDetector.invisibleChar')}
          />
          <CheckboxWithDesc
            checked={values.includeZeroWidthChars}
            onChange={(checked) => updateField('includeZeroWidthChars', checked)}
            title={t('hiddenCharacterDetector.zeroWidthChar')}
          />
        </Box>
      ),
    },
  ];

  return (
    <ToolContent
      title={title}
      inputComponent={`,
    ],
    ['      getGroups={null}', '      getGroups={getGroups}'],
  ],
  'src/pages/tools/image/generic/editor/index.tsx': [
    [
      "import { ToolComponentProps } from '@tools/defineTool';\n",
      "import { ToolComponentProps } from '@tools/defineTool';\nimport { useTranslation } from 'react-i18next';\n",
    ],
    [
      'export default function ImageEditor({ title }: ToolComponentProps) {\n',
      'export default function ImageEditor({ title }: ToolComponentProps) {\n  const { i18n } = useTranslation();\n',
    ],
    [
      'title="Upload Image to Edit"',
      "title={i18n.language.toLowerCase().startsWith('pt') ? 'Carregue uma imagem para editar' : 'Upload Image to Edit'}",
    ],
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

fs.copyFileSync(new URL('./virki-header.tsx', import.meta.url), 'src/components/VirkiHeader.tsx');
fs.copyFileSync(new URL('./virki-header.css', import.meta.url), 'src/components/VirkiHeader.css');
fs.mkdirSync('public/fonts', { recursive: true });
for (const filename of [
  'sora-latin-400-normal.woff2',
  'sora-latin-500-normal.woff2',
  'sora-latin-600-normal.woff2',
  'sora-latin-700-normal.woff2',
  'SORA-OFL.txt',
]) {
  fs.copyFileSync(new URL(`./assets/${filename}`, import.meta.url), `public/fonts/${filename}`);
}
console.log('patched OmniTools with Virki chrome and Sora assets');
