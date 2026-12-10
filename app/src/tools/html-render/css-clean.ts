// A small, linear CSS cleaner: it keeps only what cannot load anything. Every declaration value has to match a short
// allowlist (words, numbers, units, colours and the colour functions), and every selector a plain-selector alphabet.
// Escapes, quotes, `url()`, `image-set()`, `@import`, `@font-face` and any other at-rule simply do not pass, so no
// unescaping has to be guessed: what cannot be proven harmless is dropped. Nothing here uses a backtracking regex on
// the whole text, so a huge or hostile file cannot freeze the page.

const MAX_VALUE = 400;
const SAFE_PROPERTY = /^[a-z][a-z-]*$/;
// `url()` is allowed for one thing only: a picture embedded in the file itself.
const SAFE_VALUE = /^(?:[#\w\s.,%+/-]|(?:rgba?|hsla?)\([\d\s.,%/+-]*\)|url\(data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]*\))*$/i;
const SAFE_SELECTOR = /^[\w\s.#>+~*,:()[\]="'^$|-]*$/;

/** Splits at semicolons that are not inside parentheses (a data URL holds one). */
function splitDeclarations(text: string): string[] {
  const pieces: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') {
      depth++;
    }
    else if (text[i] === ')' && depth > 0) {
      depth--;
    }
    else if (text[i] === ';' && depth === 0) {
      pieces.push(text.slice(start, i));
      start = i + 1;
    }
  }
  pieces.push(text.slice(start));
  return pieces;
}

/** `color: red; margin: 4px` to the declarations that are safe, as `prop:value` text. */
export function cleanDeclarations(text: string): string {
  const kept: string[] = [];
  for (const piece of splitDeclarations(text)) {
    const colon = piece.indexOf(':');
    if (colon < 1) {
      continue;
    }
    const property = piece.slice(0, colon).trim().toLowerCase();
    const value = piece.slice(colon + 1).replace(/!\s*important\s*$/i, '').trim();
    if (SAFE_PROPERTY.test(property) && value.length > 0 && value.length <= MAX_VALUE && SAFE_VALUE.test(value)) {
      kept.push(`${property}:${value}`);
    }
  }
  return kept.join(';');
}

/** Removes CSS comments in one pass; a comment that never closes runs to the end. */
function stripComments(css: string): string {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const start = css.indexOf('/*', i);
    if (start < 0) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, start);
    const end = css.indexOf('*/', start + 2);
    if (end < 0) {
      break;
    }
    i = end + 2;
  }
  return out;
}

/** Skips a `{ ... }` block that starts at `open`, whatever it holds; returns the index after its closing brace. */
function skipBlock(css: string, open: number): number {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') {
      depth++;
    }
    else if (css[i] === '}' && --depth === 0) {
      return i + 1;
    }
  }
  return css.length;
}

/** The content of a `<style>` element, reduced to plain rules (`selector{prop:value;...}`). */
export function cleanCss(raw: string): string {
  const css = stripComments(raw);
  const rules: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const semicolon = css.indexOf(';', i);
    // A statement like `@import ...;` ends at its semicolon, before any block.
    if (semicolon >= 0 && (open < 0 || semicolon < open) && css.slice(i, semicolon).trimStart().startsWith('@')) {
      i = semicolon + 1;
      continue;
    }
    if (open < 0) {
      break;
    }
    const prelude = css.slice(i, open).trim();
    if (prelude.startsWith('@')) {
      i = skipBlock(css, open);
      continue;
    }
    const close = css.indexOf('}', open);
    const bodyEnd = close < 0 ? css.length : close;
    const body = cleanDeclarations(css.slice(open + 1, bodyEnd));
    if (prelude && SAFE_SELECTOR.test(prelude) && body) {
      rules.push(`${prelude}{${body}}`);
    }
    i = close < 0 ? css.length : close + 1;
  }
  return rules.join('\n');
}
