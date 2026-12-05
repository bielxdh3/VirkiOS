declare global {
  interface Window {
    /** Set by the standalone HTML shell ("Baixar"): the route of the one tool it carries. */
    __VIRKI_STANDALONE__?: string;
  }
}

/** True inside a downloaded, self-contained tool page (no server, no sidebar, hash routing). */
export function isStandalone(): boolean {
  return typeof window !== 'undefined' && typeof window.__VIRKI_STANDALONE__ === 'string';
}

/** The tool route the standalone page opens on, e.g. `/json-prettify`. */
export function standaloneToolPath(): string | undefined {
  return isStandalone() ? window.__VIRKI_STANDALONE__ : undefined;
}

/** Locale a standalone page opens in (messages travel with the core) and its `<html lang>`. */
export const STANDALONE_LOCALE = 'pt';
export const STANDALONE_HTML_LANG = 'pt-BR';
