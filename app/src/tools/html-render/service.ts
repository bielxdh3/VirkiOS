// HTML code to a picture or a PDF, in the browser. This file holds the parts that need no screen: cleaning the HTML,
// cutting the picture into pages and putting the pages in a PDF. The drawing itself is in render.ts.
import sanitizeHtml from 'sanitize-html';
import { PDFDocument } from 'pdf-lib';
import { cleanCss, cleanDeclarations } from './css-clean';

export const PAGE_WIDTH = 794; // A4 at 96 dpi, in CSS pixels
export const PAGE_HEIGHT = 1123;

const TAGS = sanitizeHtml.defaults.allowedTags.concat(['style', 'img', 'h1', 'h2', 'span', 'div', 'section', 'article', 'header', 'footer', 'main', 'nav', 'figure', 'figcaption', 'small', 'mark', 'u', 's', 'del', 'ins']);

/** The text of every <style> element, found by the HTML parser (sanitize-html keeps style text out of its text filter). */
function styleText(html: string): string {
  const onlyStyles = sanitizeHtml(html, {
    allowedTags: ['style'],
    allowedAttributes: {},
    allowVulnerableTags: true,
    nonTextTags: ['script', 'textarea', 'option'],
    // Text outside <style> is dropped; the text inside it is not given to this filter, so it comes through as it is.
    textFilter: () => '',
  });
  let css = '';
  for (let at = onlyStyles.indexOf('<style>'); at >= 0;) {
    const close = onlyStyles.indexOf('</style>', at);
    if (close < 0) {
      break;
    }
    css += `${onlyStyles.slice(at + '<style>'.length, close)}\n`;
    at = onlyStyles.indexOf('<style>', close);
  }
  return css;
}

/** No scripts, frames, forms or links to load: only the HTML code itself, with embedded pictures allowed. */
export function sanitizeForRender(html: string): string {
  const body = sanitizeHtml(html, {
    allowedTags: TAGS.filter((tag) => tag !== 'style'),
    allowedAttributes: { '*': ['style', 'class', 'colspan', 'rowspan', 'align', 'width', 'height'], a: ['href'], img: ['src', 'alt', 'width', 'height'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    transformTags: {
      '*': (tagName, attribs) => (attribs.style === undefined ? { tagName, attribs } : { tagName, attribs: { ...attribs, style: cleanDeclarations(attribs.style) } }),
    },
  });
  // The page's own stylesheet is kept, reduced by css-clean.ts to plain rules that cannot load anything.
  const css = cleanCss(styleText(html));
  return css ? `<style>${css}</style>${body}` : body;
}

export { cleanCss };

const MAX_CANVAS_SIDE = 32000;
const MAX_CANVAS_PIXELS = 200_000_000;

/**
 * How much to magnify the page when drawing it: 2x for sharp text, less for a very tall page so the canvas stays
 * inside what browsers can make (about 32000 px a side and a few hundred million pixels), never below 0.25.
 */
export function safeScale(height: number, width = PAGE_WIDTH): number {
  const bySide = MAX_CANVAS_SIDE / Math.max(1, height);
  const byArea = Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, height * width));
  return Math.max(0.25, Math.min(2, bySide, byArea));
}

/** Cuts a tall picture into page-sized pieces (the last one may be shorter). */
export function pageSlices(totalHeight: number, pageHeight: number): { y: number; height: number }[] {
  const slices: { y: number; height: number }[] = [];
  for (let y = 0; y < totalHeight; y += pageHeight) {
    slices.push({ y, height: Math.min(pageHeight, totalHeight - y) });
  }
  return slices.length > 0 ? slices : [{ y: 0, height: Math.max(1, totalHeight) }];
}

export interface PagePng {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** One A4 page for each picture, each placed at the top and scaled to the page width. */
export async function pdfFromPages(pages: PagePng[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const p of pages) {
    const image = await pdf.embedPng(p.bytes);
    const page = pdf.addPage([595.28, 841.89]);
    const scale = page.getWidth() / p.width;
    const height = p.height * scale;
    page.drawImage(image, { x: 0, y: page.getHeight() - height, width: page.getWidth(), height });
  }
  return pdf.save();
}
