// @vitest-environment jsdom
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { UnreadableSvgError, cleanSvg, convertSvgToPdf, lengthToPx, svgSize } from './service';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect x="10" y="10" width="80" height="40" fill="#f00"/><circle cx="150" cy="50" r="30" fill="blue"/></svg>';

describe('lengthToPx', () => {
  it('reads units and refuses percentages', () => {
    expect(lengthToPx('96')).toBe(96);
    expect(lengthToPx('1in')).toBe(96);
    expect(lengthToPx('72pt')).toBe(96);
    expect(lengthToPx('25.4mm')).toBeCloseTo(96);
    expect(lengthToPx('100%')).toBeNull();
  });
});

describe('svgSize', () => {
  it('uses width and height, else the viewBox', () => {
    const doc = new DOMParser().parseFromString(SVG, 'image/svg+xml').documentElement;
    expect(svgSize(doc)).toEqual({ width: 200, height: 100 });
    const noSize = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"/>', 'image/svg+xml').documentElement;
    expect(svgSize(noSize)).toEqual({ width: 30, height: 20 });
  });
});

describe('cleanSvg', () => {
  it('drops scripts, handlers and remote pictures but keeps shapes and embedded pictures', () => {
    const svg = cleanSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="x()" width="10" height="10"><script>alert(1)</script><rect width="5" height="5" onclick="x()"/><image href="https://evil.test/a.png"/><image href="data:image/png;base64,AAAA"/></svg>',
    );
    const html = svg.outerHTML;
    expect(html).not.toMatch(/script|alert|onload|onclick|evil\.test/);
    expect(html).toContain('<rect');
    expect(html).toContain('data:image/png');
  });

  it('refuses text that is not an SVG', () => {
    expect(() => cleanSvg('<html></html>')).toThrow(UnreadableSvgError);
    expect(() => cleanSvg('not xml <')).toThrow(UnreadableSvgError);
  });
});

describe('convertSvgToPdf', () => {
  it('makes a PDF page as big as the drawing', async () => {
    const out = await convertSvgToPdf(new File([SVG], 'logo.svg'), { page: 'fit' });
    expect(out.name).toBe('logo.pdf');
    const pdf = await PDFDocument.load(await out.arrayBuffer());
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(150, 0);
    expect(pdf.getPage(0).getHeight()).toBeCloseTo(75, 0);
  });

  it('can put it on an A4 page', async () => {
    const out = await convertSvgToPdf(new File([SVG], 'logo.svg'), { page: 'a4' });
    const pdf = await PDFDocument.load(await out.arrayBuffer());
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 0);
  });
});
