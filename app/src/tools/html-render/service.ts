// HTML code to a picture or a PDF, in the browser. This file holds the parts that need no screen: cleaning the HTML,
// cutting the picture into pages and putting the pages in a PDF. The drawing itself is in render.ts.
import sanitizeHtml from 'sanitize-html';
import { PDFDocument } from 'pdf-lib';

export const PAGE_WIDTH = 794; // A4 at 96 dpi, in CSS pixels
export const PAGE_HEIGHT = 1123;

const TAGS = sanitizeHtml.defaults.allowedTags.concat(['style', 'img', 'h1', 'h2', 'span', 'div', 'section', 'article', 'header', 'footer', 'main', 'nav', 'figure', 'figcaption', 'small', 'mark', 'u', 's', 'del', 'ins']);

/** Keeps only CSS that loads nothing from outside: no @import and no url() except embedded data. */
export function cleanCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)(?!data:image\/)[^)]*\1\s*\)/gi, 'none');
}

/** No scripts, frames, forms or links to load: only the HTML code itself, with embedded pictures allowed. */
export function sanitizeForRender(html: string): string {
  const clean = sanitizeHtml(html, {
    allowedTags: TAGS,
    allowedAttributes: { '*': ['style', 'class', 'colspan', 'rowspan', 'align', 'width', 'height'], a: ['href'], img: ['src', 'alt', 'width', 'height'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    allowVulnerableTags: true,
    transformTags: {
      '*': (tagName, attribs) => (attribs.style ? { tagName, attribs: { ...attribs, style: cleanCss(attribs.style) } } : { tagName, attribs }),
    },
  });
  // <style> blocks survive sanitize-html as they are; clean what is inside them.
  return clean.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, open: string, css: string, close: string) => `${open}${cleanCss(css)}${close}`);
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
