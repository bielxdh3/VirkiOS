import JSZip from 'jszip';
import markdownDocx, { Packer } from 'markdown-docx';
import { describe, expect, it } from 'vitest';
import { EmptyDocumentError, cleanToXhtml, convertToEpub, plainText } from './service';

async function open(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, zip: await JSZip.loadAsync(bytes) };
}

describe('convertToEpub', () => {
  it('builds a valid EPUB 3 with one chapter for each h1', async () => {
    const md = 'Intro text.\n\n# One\n\nFirst **chapter** & more.\n\n## Part\n\nx\n\n# Two\n\nSecond chapter.\n';
    const out = await convertToEpub(new File([md], 'book.md'), { language: 'en', introTitle: 'Start' });
    expect(out.name).toBe('book.epub');
    const { bytes, zip } = await open(out);
    // mimetype is the first entry and is stored, not compressed.
    expect(new TextDecoder().decode(bytes.slice(30, 38))).toBe('mimetype');
    expect(bytes[8]).toBe(0);
    expect(Object.keys(zip.files)[0]).toBe('mimetype');
    expect(await zip.file('mimetype')!.async('string')).toBe('application/epub+zip');
    expect(await zip.file('META-INF/container.xml')!.async('string')).toContain('OEBPS/content.opf');
    const opf = await zip.file('OEBPS/content.opf')!.async('string');
    expect(opf).toContain('version="3.0"');
    expect(opf).toContain('properties="nav"');
    expect(opf).toContain('dcterms:modified');
    expect(opf.match(/<itemref /g)).toHaveLength(3);
    const nav = await zip.file('OEBPS/nav.xhtml')!.async('string');
    expect(nav).toContain('epub:type="toc"');
    expect(nav).toContain('>Start</a>');
    expect(nav).toContain('>One</a>');
    expect(nav).toContain('>Two</a>');
    const c2 = await zip.file('OEBPS/chapter2.xhtml')!.async('string');
    expect(c2).toContain('<h1>One</h1>');
    expect(c2).toContain('<strong>chapter</strong> &amp; more.');
    expect(c2).toContain('<h2>Part</h2>');
    expect(c2).not.toContain('Second chapter');
    expect(await zip.file('OEBPS/chapter3.xhtml')!.async('string')).toContain('Second chapter.');
  });

  it('turns plain text into paragraphs and escapes it', async () => {
    const out = await convertToEpub(new File(['a < b\n\nsecond'], 'n.txt'));
    const { zip } = await open(out);
    const c1 = await zip.file('OEBPS/chapter1.xhtml')!.async('string');
    expect(c1).toContain('<p>a &lt; b</p>');
    expect(c1).toContain('<p>second</p>');
  });

  it('removes scripts and remote loads from HTML', async () => {
    const html = '<h1>Hi</h1><script>alert(1)</script><img src="https://evil.test/x.png"><p onclick="x()">ok<br>line</p><a href="javascript:alert(1)">bad</a>';
    const out = await convertToEpub(new File([html], 'p.html'));
    const { zip } = await open(out);
    const c1 = await zip.file('OEBPS/chapter1.xhtml')!.async('string');
    expect(c1).not.toMatch(/script|alert|evil|onclick|<img/);
    expect(c1).toContain('<br />');
    expect(c1).toContain('<p>ok');
  });

  it('reads a Word file', async () => {
    const doc = await markdownDocx('# Título\n\nTexto **forte**.');
    const file = new File([await Packer.toBlob(doc)], 'rel.docx');
    const { zip } = await open(await convertToEpub(file));
    const c1 = await zip.file('OEBPS/chapter1.xhtml')!.async('string');
    expect(c1).toContain('Título');
    expect(c1).toContain('<strong>forte</strong>');
  });

  it('refuses a document with no text', async () => {
    await expect(convertToEpub(new File(['   \n'], 'e.md'))).rejects.toBeInstanceOf(EmptyDocumentError);
  });

  it('cleanToXhtml closes void tags', () => {
    expect(cleanToXhtml('<p>a<br>b</p><hr>')).toBe('<p>a<br />b</p><hr />');
  });
});

describe('plainText', () => {
  it('never lets a script through, even with broken or nested tags', () => {
    expect(plainText('<scr<script>ipt>alert(1)</scr</script>ipt>')).not.toMatch(/<script|<\/script/i);
    expect(plainText('<script')).not.toContain('<script');
    expect(plainText('<script src=x')).not.toContain('<script');
    expect(plainText('a<b>c</b>d')).toBe('acd');
    expect(plainText('1 &lt; 2 &amp; 3')).toBe('1 < 2 & 3');
  });

  it('keeps hostile headings out of the book titles', async () => {
    const out = await convertToEpub(new File(['<h1><scr<script>ipt>alert(1)</scr</script>ipt>Title</h1><p>x</p>'], 'h.html'));
    const zip = await JSZip.loadAsync(await out.arrayBuffer());
    const all = (await Promise.all(Object.keys(zip.files).filter((n) => n.endsWith('xhtml')).map((n) => zip.file(n)!.async('string')))).join('');
    // Left-over letters are plain text; what matters is that no script element exists.
    expect(all).not.toMatch(/<script/i);
    expect(all).not.toMatch(/<scr/i);
  });

  it('never makes a script element out of a broken script tag, and still refuses a document with nothing in it', async () => {
    // An unclosed "<script" is just text for an HTML parser; what matters is that no script element comes out of it.
    const out = await convertToEpub(new File(['<script'], 'e.html'));
    const zip = await JSZip.loadAsync(await out.arrayBuffer());
    expect(await zip.file('OEBPS/chapter1.xhtml')!.async('string')).not.toMatch(/<script/i);
    await expect(convertToEpub(new File(['<script>alert(1)</script>'], 'e.html'))).rejects.toBeInstanceOf(EmptyDocumentError);
  });
});
