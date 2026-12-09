import { PDFDocument, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { itemsToMarkdown } from './layout';
import { NoTextError, convertPdfToMarkdown } from './service';

const item = (str: string, x: number, y: number, size: number) => ({ str, x, y, size, width: str.length * size * 0.5 });

describe('itemsToMarkdown', () => {
  it('turns big text into headings, lists into lists and spaced lines into paragraphs', () => {
    const md = itemsToMarkdown([
      [
        item('My Title', 50, 780, 28),
        item('Section', 50, 740, 18),
        item('First line of the', 50, 700, 12),
        item('same paragraph.', 50, 686, 12),
        item('A second paragraph.', 50, 650, 12),
        item('•', 50, 620, 12),
        item('apples', 62, 620, 12),
        item('•', 50, 606, 12),
        item('pears', 62, 606, 12),
        item('1.', 50, 580, 12),
        item('one', 64, 580, 12),
        item('2.', 50, 566, 12),
        item('two', 64, 566, 12),
      ],
    ]);
    expect(md).toBe('# My Title\n\n## Section\n\nFirst line of the same paragraph.\n\nA second paragraph.\n\n- apples\n- pears\n\n1. one\n2. two\n');
  });

  it('joins pieces of one line and splits lines by their height', () => {
    const md = itemsToMarkdown([[item('Hello', 50, 700, 12), item('world', 90, 700, 12), item('Next', 50, 640, 12)]]);
    expect(md).toBe('Hello world\n\nNext\n');
  });

  it('gives nothing for a page without text', () => {
    expect(itemsToMarkdown([[]])).toBe('');
  });
});

async function makePdf(draw: (page: ReturnType<PDFDocument['addPage']>, fonts: { regular: Awaited<ReturnType<PDFDocument['embedFont']>>; bold: Awaited<ReturnType<PDFDocument['embedFont']>> }) => void) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  draw(doc.addPage([595, 842]), { regular, bold });
  return new File([(await doc.save()) as BlobPart], 'doc.pdf', { type: 'application/pdf' });
}

describe('convertPdfToMarkdown', () => {
  it('reads a real PDF with a title, body text and a list', async () => {
    const file = await makePdf((page, { regular, bold }) => {
      page.drawText('Big Title', { x: 50, y: 780, size: 28, font: bold });
      page.drawText('This is the body text of the page.', { x: 50, y: 740, size: 12, font: regular });
      page.drawText('It continues on a second line here.', { x: 50, y: 726, size: 12, font: regular });
      page.drawText('A new paragraph starts here.', { x: 50, y: 690, size: 12, font: regular });
      page.drawText('• first item', { x: 50, y: 660, size: 12, font: regular });
      page.drawText('• second item', { x: 50, y: 646, size: 12, font: regular });
    });
    const out = await convertPdfToMarkdown(file);
    expect(out.name).toBe('doc.md');
    expect(await out.text()).toBe(
      '# Big Title\n\nThis is the body text of the page. It continues on a second line here.\n\nA new paragraph starts here.\n\n- first item\n- second item\n',
    );
  });

  it('explains a PDF with no text (a scan)', async () => {
    const file = await makePdf(() => {});
    await expect(convertPdfToMarkdown(file)).rejects.toBeInstanceOf(NoTextError);
  });
});
