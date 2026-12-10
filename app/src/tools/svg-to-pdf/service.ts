// SVG to a vector PDF in the browser with svg2pdf.js and jsPDF (https://github.com/yWorks/svg2pdf.js, MIT).
// The drawing stays vector (text and shapes are not turned into a picture). The SVG is cleaned first: no scripts, no
// event handlers and no picture loaded from the internet.
import DOMPurify from 'dompurify';
import { cleanStyleAttribute, isSafeHref, isSafeValue } from './svg-safety';
import { jsPDF } from 'jspdf';

export type PdfPage = 'fit' | 'a4';

export class UnreadableSvgError extends Error {
  constructor(cause?: unknown) {
    super('unreadable svg', { cause });
    this.name = 'UnreadableSvgError';
  }
}

const UNIT_TO_PX: Record<string, number> = { '': 1, px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

/** "10mm" or "120" to CSS pixels; null for percentages and anything else. */
export function lengthToPx(value: string | null): number | null {
  const match = /^\s*([\d.]+)\s*(px|pt|pc|mm|cm|in)?\s*$/i.exec(value ?? '');
  return match ? Number.parseFloat(match[1]) * UNIT_TO_PX[(match[2] ?? '').toLowerCase()] : null;
}

/** The size of the drawing in CSS pixels: width and height, or else the viewBox. */
export function svgSize(svg: Element): { width: number; height: number } | null {
  const viewBox = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const box = viewBox && viewBox.length === 4 && viewBox.every(Number.isFinite) ? { width: viewBox[2], height: viewBox[3] } : null;
  const width = lengthToPx(svg.getAttribute('width')) ?? box?.width;
  const height = lengthToPx(svg.getAttribute('height')) ?? box?.height;
  return width && height && width > 0 && height > 0 ? { width, height } : null;
}

// Own instance, so the hook below never touches the DOMPurify the rest of the portal uses. Made on first use: the
// module is also loaded where there is no `window` (the tool list is built in tests and on the server).
let purifier: ReturnType<typeof DOMPurify> | null = null;
function purify() {
  if (!purifier) {
    purifier = DOMPurify(window);
    purifier.addHook('uponSanitizeAttribute', (node, data) => {
      const name = data.attrName.toLowerCase();
      if (name === 'href' || name === 'xlink:href') {
        data.keepAttr = isSafeHref(data.attrValue, node.localName);
      }
      else if (name === 'style') {
        const style = cleanStyleAttribute(data.attrValue);
        data.attrValue = style;
        data.keepAttr = style !== '';
      }
      else if (!isSafeValue(data.attrValue)) {
        // Any other attribute (fill, filter, clip-path, ...) that points outside the file, or hides a url() behind an escape.
        data.keepAttr = false;
      }
    });
  }
  return purifier;
}

/** Parses and cleans an SVG; the result is a detached element. */
export function cleanSvg(text: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') {
    throw new UnreadableSvgError();
  }
  const clean = purify().sanitize(doc.documentElement, {
    USE_PROFILES: { svg: true, svgFilters: true },
    // <style> could restyle the whole portal (the drawing is attached to the page while it is measured) and @import
    // from it would be fetched; feImage loads a picture. Neither is needed for a drawing.
    FORBID_TAGS: ['style', 'feImage'],
    ADD_TAGS: ['use'],
    RETURN_DOM: true,
  }) as unknown as Element;
  const svg = clean.localName === 'svg' ? clean : clean.querySelector('svg');
  if (!svg) {
    throw new UnreadableSvgError();
  }
  return svg as unknown as SVGSVGElement;
}

type Svg2pdf = typeof import('svg2pdf.js').svg2pdf;

/**
 * The browser build of svg2pdf.js imports jsPDF. Node (the tests) runs its UMD build instead, which reads jsPDF from
 * a global and publishes itself as a global.
 */
async function loadSvg2pdf(): Promise<Svg2pdf> {
  const scope = globalThis as { jspdf?: unknown; svg2pdf?: { svg2pdf: Svg2pdf } };
  scope.jspdf ??= { jsPDF };
  const mod = (await import('svg2pdf.js')) as unknown as { svg2pdf?: Svg2pdf; default?: { svg2pdf: Svg2pdf } };
  return mod.svg2pdf ?? mod.default?.svg2pdf ?? scope.svg2pdf!.svg2pdf;
}

const A4 = { width: 595.28, height: 841.89 };

export async function convertSvgToPdf(file: File, { page }: { page: PdfPage }): Promise<File> {
  const svg = cleanSvg(await file.text());
  const size = svgSize(svg);
  if (!size) {
    throw new UnreadableSvgError();
  }
  // CSS pixels to PDF points.
  const natural = { width: size.width * 0.75, height: size.height * 0.75 };
  const sheet = page === 'a4' ? A4 : natural;
  const scale = page === 'a4' ? Math.min(1, (A4.width - 72) / natural.width, (A4.height - 72) / natural.height) : 1;
  const width = natural.width * scale;
  const height = natural.height * scale;
  const pdf = new jsPDF({ unit: 'pt', format: [sheet.width, sheet.height], orientation: sheet.width > sheet.height ? 'landscape' : 'portrait' });
  // svg2pdf measures text and shapes, so the drawing must be in the page for a moment.
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden;visibility:hidden';
  holder.appendChild(svg);
  document.body.appendChild(holder);
  try {
    await (await loadSvg2pdf())(svg, pdf, { x: (sheet.width - width) / 2, y: page === 'a4' ? 36 : 0, width, height });
  }
  catch (error) {
    throw new UnreadableSvgError(error);
  }
  finally {
    holder.remove();
  }
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([pdf.output('arraybuffer')], `${base}.pdf`, { type: 'application/pdf' });
}
