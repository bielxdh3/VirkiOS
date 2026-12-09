// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { BadPptxError, pptxToMarkdown } from './pptx';

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const para = (text: string, props = '') => `<a:p>${props}<a:r><a:t>${text}</a:t></a:r></a:p>`;
const shape = (body: string, ph = '') => `<p:sp><p:nvSpPr><p:cNvPr id="1" name="s"/><p:cNvSpPr/><p:nvPr>${ph}</p:nvPr></p:nvSpPr><p:txBody><a:bodyPr/>${body}</p:txBody></p:sp>`;
const slide = (shapes: string) => `<?xml version="1.0"?><p:sld ${NS}><p:cSld><p:spTree>${shapes}</p:spTree></p:cSld></p:sld>`;
const REL = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';

async function deck() {
  const zip = new JSZip();
  // The presentation lists slide2 first: the order of the deck is the one in presentation.xml, not the file numbers.
  zip.file('ppt/presentation.xml', `<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst></p:presentation>`);
  zip.file('ppt/_rels/presentation.xml.rels', `<Relationships ${REL}><Relationship Id="rId1" Type="x/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="x/slide" Target="slides/slide2.xml"/></Relationships>`);
  zip.file('ppt/slides/slide1.xml', slide(
    shape(para('Plain old slide'), '<p:ph type="title"/>')
    + shape(`${para('Point one', '<a:pPr lvl="0"><a:buChar char="•"/></a:pPr>')}${para('Sub point', '<a:pPr lvl="1"><a:buChar char="–"/></a:pPr>')}${para('Just text')}`)
    + '<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><a:txBody>' + para('Name') + '</a:txBody></a:tc><a:tc><a:txBody>' + para('Qty | n') + '</a:txBody></a:tc></a:tr><a:tr><a:tc><a:txBody>' + para('Pens') + '</a:txBody></a:tc><a:tc><a:txBody>' + para('3') + '</a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>',
  ));
  zip.file('ppt/slides/slide2.xml', slide(shape(para('Opening'), '<p:ph type="ctrTitle"/>')));
  zip.file('ppt/slides/_rels/slide2.xml.rels', `<Relationships ${REL}><Relationship Id="rId1" Type="http://x/notesSlide" Target="../notesSlides/notesSlide1.xml"/></Relationships>`);
  zip.file('ppt/notesSlides/notesSlide1.xml', slide(shape(para('7'), '<p:ph type="sldNum"/>') + shape(para('Say hello first'), '<p:ph type="body"/>')));
  return new Blob([await zip.generateAsync({ type: 'arraybuffer' })]);
}

describe('pptxToMarkdown', () => {
  it('writes titles, lists, tables and notes in the order of the presentation', async () => {
    expect(await pptxToMarkdown(await deck())).toBe(
      '<!-- Slide 1 -->\n\n# Opening\n\n### Notes\n\nSay hello first\n\n---\n\n'
      + '<!-- Slide 2 -->\n\n# Plain old slide\n\n- Point one\n  - Sub point\n\nJust text\n\n'
      + '| Name | Qty \\| n |\n| --- | --- |\n| Pens | 3 |\n',
    );
  });

  it('refuses a file that is not a presentation', async () => {
    await expect(pptxToMarkdown(new Blob(['not a zip']))).rejects.toThrow(BadPptxError);
    await expect(pptxToMarkdown(new Blob([await new JSZip().file('a.txt', 'x').generateAsync({ type: 'arraybuffer' })]))).rejects.toThrow(BadPptxError);
  });

  it('escapes a backslash too, so a cell cannot end with a backslash that eats the next pipe', async () => {
    const zip = new JSZip();
    zip.file('ppt/presentation.xml', `<p:presentation ${NS}><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>`);
    zip.file('ppt/_rels/presentation.xml.rels', `<Relationships ${REL}><Relationship Id="rId1" Type="x/slide" Target="slides/slide1.xml"/></Relationships>`);
    const tc = (t: string) => `<a:tc><a:txBody>${para(t)}</a:txBody></a:tc>`;
    zip.file('ppt/slides/slide1.xml', slide(`<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr>${tc('H1')}${tc('H2')}</a:tr><a:tr>${tc('a\\|b')}${tc('c\\')}</a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`));
    const md = await pptxToMarkdown(new Blob([await zip.generateAsync({ type: 'arraybuffer' })]));
    // Backslash doubled first, then the pipe escaped: the text a\|b becomes a\\\|b and c\ becomes c\\.
    expect(md).toContain('| a\\\\\\|b | c\\\\ |');
  });
});
