import { describe, expect, it } from 'vitest';
import markdownDocx, { Packer } from 'markdown-docx';
import { BadDocxError, convertDocx } from './service';

async function docxFrom(markdown: string, name = 'relatorio.docx') {
  const doc = await markdownDocx(markdown);
  const blob = await Packer.toBlob(doc);
  return new File([blob], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

describe('convertDocx', () => {
  it('turns headings, bold, italic, lists and links of a Word file into Markdown', async () => {
    const file = await docxFrom('# Título\n\nTexto com **negrito** e *itálico*.\n\n- um\n- dois\n\n[Virki](https://example.com)\n\n| Nome | Valor |\n|---|---|\n| A | 1 |');
    const out = await convertDocx(file, 'md');
    expect(out.name).toBe('relatorio.md');
    expect(out.type).toBe('text/markdown');
    const md = await out.text();
    expect(md).toMatch(/^# Título$/m);
    expect(md).toContain('**negrito**');
    expect(md).toMatch(/[*_]itálico[*_]/);
    expect(md).toMatch(/^- um$/m);
    expect(md).toMatch(/^\| A \| 1 \|$/m);
    expect(md).toContain('[Virki](https://example.com)');
  });

  it('can give HTML instead', async () => {
    const out = await convertDocx(await docxFrom('# Oi'), 'html');
    expect(out.name).toBe('relatorio.html');
    expect(out.type).toBe('text/html');
    expect(await out.text()).toContain('<h1>Oi</h1>');
  });

  it('throws BadDocxError for a file that is not a Word document', async () => {
    await expect(convertDocx(new File(['not a zip'], 'x.docx'), 'md')).rejects.toBeInstanceOf(BadDocxError);
  });
});
