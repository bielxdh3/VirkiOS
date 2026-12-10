import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { cleanCss, pageSlices, pdfFromPages, sanitizeForRender } from './service';

// A 1x1 PNG.
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

describe('sanitizeForRender', () => {
  it('drops scripts, frames, forms and event handlers', () => {
    const out = sanitizeForRender('<h1 onclick="x()">Hi</h1><script>alert(1)</script><iframe src="https://a.test"></iframe><form action="/x"><input></form><link rel="stylesheet" href="https://a.test/a.css">');
    expect(out).toBe('<h1>Hi</h1>');
  });

  it('keeps embedded pictures but not remote ones', () => {
    const out = sanitizeForRender('<img src="data:image/png;base64,AAAA"><img src="https://evil.test/a.png"><img src="//evil.test/b.png">');
    expect(out).toContain('data:image/png;base64,AAAA');
    expect(out).not.toContain('evil.test');
  });

  it('removes remote loads from CSS', () => {
    const out = sanitizeForRender('<style>@import url(https://evil.test/a.css); p { background: url("https://evil.test/b.png"); color: red }</style><p style="background:url(http://evil.test/c.png);color:blue">x</p>');
    expect(out).not.toContain('evil.test');
    // The cleaner rewrites rules in its own plain form, so only the declaration itself is compared.
    expect(out).toMatch(/color:\s*red/);
    expect(out).toContain('color:blue');
  });

  it('cleanCss keeps data pictures', () => {
    expect(cleanCss('a{background:url(data:image/png;base64,AA)}')).toContain('data:image/png');
  });
});

describe('pageSlices', () => {
  it('cuts a tall picture into pages and keeps the remainder', () => {
    expect(pageSlices(2500, 1000)).toEqual([{ y: 0, height: 1000 }, { y: 1000, height: 1000 }, { y: 2000, height: 500 }]);
    expect(pageSlices(800, 1000)).toEqual([{ y: 0, height: 800 }]);
  });
});

describe('pdfFromPages', () => {
  it('makes one A4 page for each picture', async () => {
    const bytes = await pdfFromPages([{ bytes: PNG, width: 794, height: 1123 }, { bytes: PNG, width: 794, height: 400 }]);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28);
  });
});
