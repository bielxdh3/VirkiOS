// The formats Virki offers for pandoc. Names are pandoc's own (`pandoc --list-input-formats`).

export interface InputFormat {
  /** pandoc's name for the format. */
  id: string;
  extensions: string[];
}

export interface OutputFormat {
  id: string;
  extension: string;
  mime: string;
  /** The result is a ZIP-based or binary file, not text. */
  binary: boolean;
  /** pandoc makes a whole document even without `--standalone`. */
  alwaysStandalone: boolean;
}

export const INPUT_FORMATS: InputFormat[] = [
  { id: 'markdown', extensions: ['.md', '.markdown', '.txt', '.text'] },
  { id: 'gfm', extensions: [] },
  { id: 'commonmark', extensions: [] },
  { id: 'html', extensions: ['.html', '.htm', '.xhtml'] },
  { id: 'docx', extensions: ['.docx'] },
  { id: 'odt', extensions: ['.odt'] },
  { id: 'epub', extensions: ['.epub'] },
  { id: 'latex', extensions: ['.tex', '.latex'] },
  { id: 'rst', extensions: ['.rst'] },
  { id: 'org', extensions: ['.org'] },
  { id: 'rtf', extensions: ['.rtf'] },
  { id: 'textile', extensions: ['.textile'] },
  { id: 'mediawiki', extensions: ['.wiki', '.mediawiki'] },
  { id: 'typst', extensions: ['.typ', '.typst'] },
  { id: 'ipynb', extensions: ['.ipynb'] },
  { id: 'csv', extensions: ['.csv'] },
  { id: 'tsv', extensions: ['.tsv'] },
  { id: 'docbook', extensions: ['.dbk', '.docbook'] },
  { id: 'opml', extensions: ['.opml'] },
  { id: 'fb2', extensions: ['.fb2'] },
  { id: 'json', extensions: ['.json'] },
];

export const OUTPUT_FORMATS: OutputFormat[] = [
  { id: 'markdown', extension: '.md', mime: 'text/markdown', binary: false, alwaysStandalone: false },
  { id: 'gfm', extension: '.md', mime: 'text/markdown', binary: false, alwaysStandalone: false },
  { id: 'html', extension: '.html', mime: 'text/html', binary: false, alwaysStandalone: false },
  { id: 'docx', extension: '.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', binary: true, alwaysStandalone: true },
  { id: 'odt', extension: '.odt', mime: 'application/vnd.oasis.opendocument.text', binary: true, alwaysStandalone: true },
  { id: 'epub3', extension: '.epub', mime: 'application/epub+zip', binary: true, alwaysStandalone: true },
  { id: 'latex', extension: '.tex', mime: 'application/x-tex', binary: false, alwaysStandalone: false },
  { id: 'typst', extension: '.typ', mime: 'text/plain', binary: false, alwaysStandalone: false },
  { id: 'rst', extension: '.rst', mime: 'text/x-rst', binary: false, alwaysStandalone: false },
  { id: 'org', extension: '.org', mime: 'text/plain', binary: false, alwaysStandalone: false },
  { id: 'asciidoc', extension: '.adoc', mime: 'text/plain', binary: false, alwaysStandalone: false },
  { id: 'mediawiki', extension: '.wiki', mime: 'text/plain', binary: false, alwaysStandalone: false },
  { id: 'rtf', extension: '.rtf', mime: 'application/rtf', binary: false, alwaysStandalone: true },
  { id: 'plain', extension: '.txt', mime: 'text/plain', binary: false, alwaysStandalone: false },
  { id: 'ipynb', extension: '.ipynb', mime: 'application/x-ipynb+json', binary: false, alwaysStandalone: true },
  { id: 'json', extension: '.json', mime: 'application/json', binary: false, alwaysStandalone: false },
];

/** The input format an extension suggests, or null when the user has to pick one. */
export function detectInputFormat(fileName: string): string | null {
  const ext = /\.[^.]+$/.exec(fileName)?.[0].toLowerCase();
  return (ext && INPUT_FORMATS.find((f) => f.extensions.includes(ext))?.id) || null;
}

export const ALL_INPUT_EXTENSIONS = INPUT_FORMATS.flatMap((f) => f.extensions);
