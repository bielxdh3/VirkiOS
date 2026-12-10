import { describe, expect, it } from 'vitest';
import { FAMILY_OF, MIME_OF, OUTPUTS_OF, checkPair, extensionOf, inputFormatOf, outputName } from './formats';

describe('office formats', () => {
  it('reads the format from the file name, case and htm included', () => {
    expect(inputFormatOf('Report.DOCX')).toBe('docx');
    expect(inputFormatOf('page.htm')).toBe('html');
    expect(inputFormatOf('data.v2.csv')).toBe('csv');
  });

  it('does not know a name without ending, an unknown ending, or a pdf (the engine opens office files)', () => {
    expect(inputFormatOf('README')).toBeUndefined();
    expect(inputFormatOf('.docx')).toBeUndefined();
    expect(inputFormatOf('photo.png')).toBeUndefined();
    expect(inputFormatOf('book.pdf')).toBeUndefined();
    expect(inputFormatOf('constructor')).toBeUndefined();
    expect(inputFormatOf('x.constructor')).toBeUndefined();
  });

  it('gives the ending without the dot', () => {
    expect(extensionOf('a.tar.GZ')).toBe('gz');
    expect(extensionOf('noext')).toBe('');
  });

  it('names the result after the input, replacing only the last ending', () => {
    expect(outputName('my.report.docx', 'pdf')).toBe('my.report.pdf');
    expect(outputName('notes', 'odt')).toBe('notes.odt');
  });

  it('accepts only the targets each kind of document can be saved as', () => {
    expect(checkPair('docx', 'pdf')).toBe('ok');
    expect(checkPair('xlsx', 'csv')).toBe('ok');
    expect(checkPair('pptx', 'pdf')).toBe('ok');
    expect(checkPair('docx', 'xlsx')).toBe('unsupported');
    expect(checkPair('csv', 'pptx')).toBe('unsupported');
    expect(checkPair('odp', 'docx')).toBe('unsupported');
  });

  it('calls a file that is already in the wanted format "same"', () => {
    expect(checkPair('docx', 'docx')).toBe('same');
    expect(checkPair('ods', 'ods')).toBe('same');
  });

  it('keeps every input format inside the outputs of its own family, and every output with a mime type', () => {
    for (const [format, family] of Object.entries(FAMILY_OF)) {
      expect(OUTPUTS_OF[family], format).toContain(format);
      expect(MIME_OF[format as keyof typeof MIME_OF], format).toBeTruthy();
    }
    for (const outputs of Object.values(OUTPUTS_OF)) {
      outputs.forEach((o) => expect(MIME_OF[o], o).toBeTruthy());
    }
  });
});
