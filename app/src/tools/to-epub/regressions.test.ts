// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { cleanToXhtml, convertToEpub, splitChapters } from './service';

async function chapters(html: string | Uint8Array, name = 'book.html') {
  const out = await convertToEpub(new File([html as BlobPart], name), { introTitle: 'Intro' });
  const zip = await JSZip.loadAsync(await out.arrayBuffer());
  const names = Object.keys(zip.files).filter((n) => /chapter\d+\.xhtml$/.test(n)).sort((a, b) => Number.parseInt(a.replace(/\D/g, '')) - Number.parseInt(b.replace(/\D/g, '')));
  return Promise.all(names.map((n) => zip.file(n)!.async('string')));
}

const wellFormed = (xml: string) => new DOMParser().parseFromString(xml, 'application/xhtml+xml').querySelector('parsererror') === null;

describe('to-epub regressions (found in review)', () => {
  it('makes well-formed chapters when every h1 sits inside a div', async () => {
    const all = await chapters('<div><h1>One</h1><p>a</p></div><div><h1>Two</h1><p>b</p></div>');
    expect(all).toHaveLength(2);
    for (const xml of all) {
      expect(wellFormed(xml)).toBe(true);
    }
    expect(all[0]).toContain('<h1>One</h1>');
    expect(all[1]).toContain('<h1>Two</h1>');
  });

  it('never cuts inside another element', () => {
    const parts = splitChapters('<blockquote><h1>In a quote</h1></blockquote><h1>Top</h1><p>x</p>', 'Intro');
    expect(parts.map((p) => p.title)).toEqual(['Intro', 'Top']);
    expect(parts[0].body).toBe('<blockquote><h1>In a quote</h1></blockquote>');
  });

  it('does not turn the page title into body text or a chapter', async () => {
    const all = await chapters('<html><head><title>My Page</title></head><body><h1>A</h1><p>x</p></body></html>');
    expect(all).toHaveLength(1);
    expect(all[0]).not.toContain('My Page</p>');
    expect(all[0]).toContain('<h1>A</h1>');
  });

  it('understands upper-case and unclosed HTML tags', () => {
    expect(cleanToXhtml('<H1>Title</H1><P>text</P><P>more')).toBe('<h1>Title</h1><p>text</p><p>more</p>');
  });

  it('writes only files into the zip, with no folder entries', async () => {
    const out = await convertToEpub(new File(['# Hi\n\ntext'], 'x.md'));
    const zip = await JSZip.loadAsync(await out.arrayBuffer());
    expect(Object.keys(zip.files).filter((n) => n.endsWith('/'))).toEqual([]);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
  });

  it('reads Windows-1252 HTML and text', async () => {
    const html = Uint8Array.from('<h1>José</h1><p>x</p>', (c) => c.charCodeAt(0));
    const all = await chapters(html);
    expect(all[0]).toContain('José');
  });
});
