export type CategoryId = 'pdf' | 'midia' | 'imagem' | 'texto' | 'dev' | 'cripto' | 'rede' | 'ia' | 'calc';

export interface VirkiCategory {
  id: CategoryId
  label: string
  color: string
  icon: string
}

export const CATEGORIES: VirkiCategory[] = [
  { id: 'pdf', label: 'PDF', color: '#FF6B5E', icon: 'file-type-pdf' },
  { id: 'midia', label: 'Vídeo e áudio', color: '#B48CFF', icon: 'movie' },
  { id: 'imagem', label: 'Imagem', color: '#FF9F5A', icon: 'photo' },
  { id: 'texto', label: 'Texto', color: '#FFB547', icon: 'align-left' },
  { id: 'dev', label: 'Dev e dados', color: '#7CE38B', icon: 'code' },
  { id: 'cripto', label: 'Cripto', color: '#FF7AB6', icon: 'lock' },
  { id: 'rede', label: 'Rede', color: '#3DD6D0', icon: 'world' },
  { id: 'ia', label: 'IA local', color: '#F5D04C', icon: 'sparkles' },
  { id: 'calc', label: 'Calculadoras e conversores', color: '#9AA0AA', icon: 'calculator' },
];

export interface Classified {
  category: CategoryId
  subcategory: string
}

const UPSTREAM_MAP: Record<string, Classified> = {
  YouTube: { category: 'midia', subcategory: 'YouTube' },
  Audio: { category: 'midia', subcategory: 'Áudio' },
  Video: { category: 'midia', subcategory: 'Vídeo' },
  Images: { category: 'imagem', subcategory: 'Editar e converter' },
  Barcodes: { category: 'imagem', subcategory: 'Códigos de barras e QR' },
  Text: { category: 'texto', subcategory: 'Texto' },
  Markdown: { category: 'texto', subcategory: 'Markdown' },
  JSON: { category: 'dev', subcategory: 'JSON' },
  XML: { category: 'dev', subcategory: 'XML' },
  YAML: { category: 'dev', subcategory: 'YAML' },
  TOML: { category: 'dev', subcategory: 'TOML' },
  Data: { category: 'dev', subcategory: 'Dados' },
  Development: { category: 'dev', subcategory: 'Desenvolvimento' },
  Default: { category: 'dev', subcategory: 'Desenvolvimento' },
  Docker: { category: 'dev', subcategory: 'Docker' },
  Web: { category: 'dev', subcategory: 'Web' },
  Cheatsheets: { category: 'dev', subcategory: 'Colas' },
  Automation: { category: 'dev', subcategory: 'Automação' },
  Crypto: { category: 'cripto', subcategory: 'Criptografia' },
  Forensic: { category: 'cripto', subcategory: 'Forense' },
  Network: { category: 'rede', subcategory: 'Rede' },
  'Audio e IA': { category: 'ia', subcategory: 'Transcrição' },
  Converters: { category: 'calc', subcategory: 'Conversores' },
  Datetime: { category: 'calc', subcategory: 'Data e hora' },
  Maths: { category: 'calc', subcategory: 'Matemática e finanças' },
  Finance: { category: 'calc', subcategory: 'Matemática e finanças' },
  Physics: { category: 'calc', subcategory: 'Física e medidas' },
  Measurement: { category: 'calc', subcategory: 'Física e medidas' },
  Generators: { category: 'calc', subcategory: 'Geradores' },
  Gaming: { category: 'calc', subcategory: 'Geradores' },
};

const PDF_RULES: [string, RegExp][] = [
  ['Segurança', /encrypt|decrypt|protect|unlock|password|redact|sanitiz|permission|remove-restrictions|remove-metadata|metadata|flatten/],
  ['OCR e texto', /ocr|extract-text|text-extract|pdf-to-text|text-to-pdf/],
  ['Editar e assinar', /edit|sign|annotat|watermark|form|stamp|header|footer|number|text-color|bookmark|table-of-contents|invert-colors|scanner-effect|overlay|layers|attachment|add-blank-page|deskew|repair|compare|background|color/],
  ['Converter', /-to-|to-pdf|pdf-to|convert|rasterize|greyscale|grayscale|linearize/],
  ['Organizar', /merge|split|rotate|reorder|organiz|delete|remove-page|extract|crop|compress|n-up|booklet|reverse|divide|posterize|multi-tool|workflow|page/],
];

/** Every subcategory name classify() can return; each one needs a taxonomy.sub.<slug> label in the locale files. */
export const SUBCATEGORY_NAMES: string[] = [...new Set([...Object.values(UPSTREAM_MAP).map((c) => c.subcategory), ...PDF_RULES.map(([name]) => name), 'Outros'])];

export function classify(tool: { path: string; category: string }): Classified {
  if (tool.category === 'PDF') {
    const slug = tool.path.replace(/^\/pdf\//, '');
    const match = PDF_RULES.find(([, re]) => re.test(slug));
    return { category: 'pdf', subcategory: match ? match[0] : 'Outros' };
  }
  const mapped = Object.hasOwn(UPSTREAM_MAP, tool.category) ? UPSTREAM_MAP[tool.category] : undefined;
  return mapped ? { ...mapped } : { category: 'dev', subcategory: 'Outros' };
}

export function classifyTool(tool: { path: string; category: string; rawCategory?: string }): Classified {
  return classify({ path: tool.path, category: tool.rawCategory ?? (tool.category || 'Development') });
}

export function categoryById(id: CategoryId): VirkiCategory {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}

export function groupByTaxonomy<T extends { path: string; category: string }>(tools: T[]): Map<CategoryId, Map<string, T[]>> {
  const result = new Map<CategoryId, Map<string, T[]>>();
  for (const tool of tools) {
    const { category, subcategory } = classify(tool);
    let subs = result.get(category);
    if (!subs) {
      subs = new Map();
      result.set(category, subs);
    }
    const list = subs.get(subcategory);
    if (list) {
      list.push(tool);
    }
    else {
      subs.set(subcategory, [tool]);
    }
  }
  return result;
}

export function slugify(sub: string): string {
  return sub
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/\s+/g, '-');
}
