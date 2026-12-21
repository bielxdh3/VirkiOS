declare global {
  interface Window {
    /** Set by the standalone HTML shell ("Baixar"): the route of the one tool it carries. */
    __VIRKI_STANDALONE__?: string;
    /** Embedded runtime files keyed by their standalone file URL. */
    __VIRKI_ASSETS__?: Record<string, string>;
  }
}

/** True inside a downloaded, self-contained tool page (no server, no sidebar, hash routing). */
export function isStandalone(): boolean {
  return typeof window !== 'undefined' && typeof window.__VIRKI_STANDALONE__ === 'string';
}

/** Resolve one packed runtime file to its embedded data or Blob URL. */
export function standaloneAssetURL(source: string): string {
  if (!isStandalone()) {
    return source;
  }
  const key = new URL(source, 'file:///virki-standalone/').href;
  return window.__VIRKI_ASSETS__?.[key] ?? source;
}

/** The tool route the standalone page opens on, e.g. `/json-prettify`. */
export function standaloneToolPath(): string | undefined {
  return isStandalone() ? window.__VIRKI_STANDALONE__ : undefined;
}

/** Locale a standalone page opens in (messages travel with the core) and its `<html lang>`. */
export const STANDALONE_LOCALE = 'pt';
export const STANDALONE_HTML_LANG = 'pt-BR';
