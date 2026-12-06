import { appBaseUrl } from '@/utils/base-url';

export { FONTS, loadFont, fontFamily, isLoadable };
export type { FontOption };

interface FontOption {
  id: string;
  label: string;
  family: string;
  note?: 'padrao' | 'leitura-facil';
}

const FONTS: readonly FontOption[] = [
  { id: 'sora', label: 'Sora', family: "'Sora', system-ui, sans-serif", note: 'padrao' },
  { id: 'satoshi', label: 'Satoshi', family: "'Satoshi', system-ui, sans-serif" },
  { id: 'inter', label: 'Inter', family: "'Inter', system-ui, sans-serif" },
  { id: 'arial', label: 'Arial', family: 'Arial, sans-serif' },
  { id: 'sistema', label: 'System UI', family: 'system-ui' },
  { id: 'geist', label: 'Geist', family: "'Geist Sans', system-ui, sans-serif" },
  { id: 'manrope', label: 'Manrope', family: "'Manrope', system-ui, sans-serif" },
  { id: 'outfit', label: 'Outfit', family: "'Outfit', system-ui, sans-serif" },
  { id: 'plus-jakarta-sans', label: 'Plus Jakarta Sans', family: "'Plus Jakarta Sans', system-ui, sans-serif" },
  { id: 'dm-sans', label: 'DM Sans', family: "'DM Sans', system-ui, sans-serif" },
  { id: 'poppins', label: 'Poppins', family: "'Poppins', system-ui, sans-serif" },
  { id: 'nunito', label: 'Nunito', family: "'Nunito', system-ui, sans-serif" },
  { id: 'lexend', label: 'Lexend', family: "'Lexend', system-ui, sans-serif" },
  { id: 'space-grotesk', label: 'Space Grotesk', family: "'Space Grotesk', system-ui, sans-serif" },
  { id: 'general-sans', label: 'General Sans', family: "'General Sans', system-ui, sans-serif" },
  { id: 'ibm-plex-sans', label: 'IBM Plex Sans', family: "'IBM Plex Sans', system-ui, sans-serif" },
  { id: 'work-sans', label: 'Work Sans', family: "'Work Sans', system-ui, sans-serif" },
  { id: 'rubik', label: 'Rubik', family: "'Rubik', system-ui, sans-serif" },
  { id: 'montserrat', label: 'Montserrat', family: "'Montserrat', system-ui, sans-serif" },
  { id: 'raleway', label: 'Raleway', family: "'Raleway', system-ui, sans-serif" },
  { id: 'figtree', label: 'Figtree', family: "'Figtree', system-ui, sans-serif" },
  { id: 'onest', label: 'Onest', family: "'Onest', system-ui, sans-serif" },
  { id: 'atkinson-hyperlegible', label: 'Atkinson Hyperlegible', family: "'Atkinson Hyperlegible', system-ui, sans-serif", note: 'leitura-facil' },
  { id: 'comic-neue', label: 'Comic Neue', family: "'Comic Neue', system-ui, sans-serif" },
  { id: 'lora', label: 'Lora', family: "'Lora', Georgia, serif" },
];

// Weights must be literal import paths (no template strings) so Vite can code-split each font;
// that is why every loader spells out its imports. Atkinson and Comic Neue only ship 400/700.
// Each loader pulls in only that font's CSS (and, through it, its woff2 files), so nothing is
// downloaded until the font is chosen. Literal import paths keep Vite able to code-split them.
const fontsourceLoaders: Record<string, (previewOnly?: boolean) => Promise<unknown>> = {
  sora: async (previewOnly = false) => { await import('@fontsource/sora/400.css'); if (previewOnly) { return; } await import('@fontsource/sora/500.css'); await import('@fontsource/sora/600.css'); await import('@fontsource/sora/700.css'); },
  inter: async (previewOnly = false) => { await import('@fontsource/inter/400.css'); if (previewOnly) { return; } await import('@fontsource/inter/500.css'); await import('@fontsource/inter/600.css'); await import('@fontsource/inter/700.css'); },
  geist: async (previewOnly = false) => { await import('@fontsource/geist-sans/400.css'); if (previewOnly) { return; } await import('@fontsource/geist-sans/500.css'); await import('@fontsource/geist-sans/600.css'); await import('@fontsource/geist-sans/700.css'); },
  manrope: async (previewOnly = false) => { await import('@fontsource/manrope/400.css'); if (previewOnly) { return; } await import('@fontsource/manrope/500.css'); await import('@fontsource/manrope/600.css'); await import('@fontsource/manrope/700.css'); },
  outfit: async (previewOnly = false) => { await import('@fontsource/outfit/400.css'); if (previewOnly) { return; } await import('@fontsource/outfit/500.css'); await import('@fontsource/outfit/600.css'); await import('@fontsource/outfit/700.css'); },
  'plus-jakarta-sans': async (previewOnly = false) => { await import('@fontsource/plus-jakarta-sans/400.css'); if (previewOnly) { return; } await import('@fontsource/plus-jakarta-sans/500.css'); await import('@fontsource/plus-jakarta-sans/600.css'); await import('@fontsource/plus-jakarta-sans/700.css'); },
  'dm-sans': async (previewOnly = false) => { await import('@fontsource/dm-sans/400.css'); if (previewOnly) { return; } await import('@fontsource/dm-sans/500.css'); await import('@fontsource/dm-sans/600.css'); await import('@fontsource/dm-sans/700.css'); },
  poppins: async (previewOnly = false) => { await import('@fontsource/poppins/400.css'); if (previewOnly) { return; } await import('@fontsource/poppins/500.css'); await import('@fontsource/poppins/600.css'); await import('@fontsource/poppins/700.css'); },
  nunito: async (previewOnly = false) => { await import('@fontsource/nunito/400.css'); if (previewOnly) { return; } await import('@fontsource/nunito/500.css'); await import('@fontsource/nunito/600.css'); await import('@fontsource/nunito/700.css'); },
  lexend: async (previewOnly = false) => { await import('@fontsource/lexend/400.css'); if (previewOnly) { return; } await import('@fontsource/lexend/500.css'); await import('@fontsource/lexend/600.css'); await import('@fontsource/lexend/700.css'); },
  'space-grotesk': async (previewOnly = false) => { await import('@fontsource/space-grotesk/400.css'); if (previewOnly) { return; } await import('@fontsource/space-grotesk/500.css'); await import('@fontsource/space-grotesk/600.css'); await import('@fontsource/space-grotesk/700.css'); },
  'ibm-plex-sans': async (previewOnly = false) => { await import('@fontsource/ibm-plex-sans/400.css'); if (previewOnly) { return; } await import('@fontsource/ibm-plex-sans/500.css'); await import('@fontsource/ibm-plex-sans/600.css'); await import('@fontsource/ibm-plex-sans/700.css'); },
  'work-sans': async (previewOnly = false) => { await import('@fontsource/work-sans/400.css'); if (previewOnly) { return; } await import('@fontsource/work-sans/500.css'); await import('@fontsource/work-sans/600.css'); await import('@fontsource/work-sans/700.css'); },
  rubik: async (previewOnly = false) => { await import('@fontsource/rubik/400.css'); if (previewOnly) { return; } await import('@fontsource/rubik/500.css'); await import('@fontsource/rubik/600.css'); await import('@fontsource/rubik/700.css'); },
  montserrat: async (previewOnly = false) => { await import('@fontsource/montserrat/400.css'); if (previewOnly) { return; } await import('@fontsource/montserrat/500.css'); await import('@fontsource/montserrat/600.css'); await import('@fontsource/montserrat/700.css'); },
  raleway: async (previewOnly = false) => { await import('@fontsource/raleway/400.css'); if (previewOnly) { return; } await import('@fontsource/raleway/500.css'); await import('@fontsource/raleway/600.css'); await import('@fontsource/raleway/700.css'); },
  figtree: async (previewOnly = false) => { await import('@fontsource/figtree/400.css'); if (previewOnly) { return; } await import('@fontsource/figtree/500.css'); await import('@fontsource/figtree/600.css'); await import('@fontsource/figtree/700.css'); },
  onest: async (previewOnly = false) => { await import('@fontsource/onest/400.css'); if (previewOnly) { return; } await import('@fontsource/onest/500.css'); await import('@fontsource/onest/600.css'); await import('@fontsource/onest/700.css'); },
  'atkinson-hyperlegible': async (previewOnly = false) => { await import('@fontsource/atkinson-hyperlegible/400.css'); if (previewOnly) { return; } await import('@fontsource/atkinson-hyperlegible/700.css'); },
  'comic-neue': async (previewOnly = false) => { await import('@fontsource/comic-neue/400.css'); if (previewOnly) { return; } await import('@fontsource/comic-neue/700.css'); },
  lora: async (previewOnly = false) => { await import('@fontsource/lora/400.css'); if (previewOnly) { return; } await import('@fontsource/lora/500.css'); await import('@fontsource/lora/600.css'); await import('@fontsource/lora/700.css'); },
};

// Fontshare fonts live in public/ and are served as plain stylesheets (a <link>, since Vite
// cannot import from public/).
const fontshareFiles: Record<string, string> = {
  satoshi: 'satoshi.css',
  'general-sans': 'general-sans.css',
};

const noLoad = new Set(['arial', 'sistema']);
const linked = new Map<string, Promise<void>>();

function linkStylesheet(file: string): Promise<void> {
  const existing = linked.get(file);
  if (existing) {
    return existing;
  }
  const promise = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${appBaseUrl}fonts/fontshare/${file}`;
    link.onload = () => resolve();
    link.onerror = () => {
      linked.delete(file);
      link.remove();
      reject(new Error(`Could not load font stylesheet ${file}`));
    };
    document.head.appendChild(link);
  });
  linked.set(file, promise);
  return promise;
}

function findFont(id: string): FontOption | undefined {
  return FONTS.find((font) => font.id === id);
}

function fontFamily(id: string): string {
  const font = findFont(id);
  if (!font) {
    throw new Error(`Unknown font: ${id}`);
  }
  return font.family;
}

// preview: only the regular weight, used to show each option in its own typeface in the picker.
async function loadFont(id: string, options: { preview?: boolean } = {}): Promise<void> {
  if (!findFont(id)) {
    throw new Error(`Unknown font: ${id}`);
  }
  if (noLoad.has(id)) {
    return;
  }
  if (fontshareFiles[id]) {
    await linkStylesheet(fontshareFiles[id]);
    return;
  }
  await fontsourceLoaders[id](options.preview);
}

function isLoadable(id: string): boolean {
  return noLoad.has(id) || id in fontshareFiles || id in fontsourceLoaders;
}
