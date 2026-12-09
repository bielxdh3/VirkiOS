import { describe, expect, it } from 'vitest';
import { convertVcfToCsv, parseVCF, toCSV } from './service';

describe('parseVCF', () => {
  it('reads name, phone, e-mail and organization (ConvertX fields)', () => {
    const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Maria Silva', 'N:Silva;Maria;;;', 'TEL;TYPE=CELL:+55 11 91234-5678', 'EMAIL:maria@example.com', 'ORG:Virki;TI', 'END:VCARD'].join('\n');
    expect(parseVCF(vcf)).toEqual([
      { 'Full Name': 'Maria Silva', 'Last Name': 'Silva', 'First Name': 'Maria', 'Phone': '+55 11 91234-5678', 'Email': 'maria@example.com', 'Organization': 'Virki' },
    ]);
  });

  it('reads files with Windows line endings (CRLF), as phones export them', () => {
    const vcf = 'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ana\r\nTEL:123\r\nEND:VCARD\r\n';
    expect(parseVCF(vcf)).toEqual([{ 'Full Name': 'Ana', 'Phone': '123' }]);
  });

  it('joins folded lines (RFC 6350: a continuation line starts with a space or tab)', () => {
    const vcf = 'BEGIN:VCARD\r\nFN:Maria da Conceição\r\n  Souza\r\nEND:VCARD';
    expect(parseVCF(vcf)[0]['Full Name']).toBe('Maria da Conceição Souza');
  });

  it('keeps every phone and e-mail of a contact instead of only the last one', () => {
    const vcf = ['BEGIN:VCARD', 'FN:João', 'TEL;TYPE=HOME:111', 'TEL;TYPE=WORK:222', 'EMAIL:a@x.com', 'EMAIL:b@x.com', 'END:VCARD'].join('\n');
    expect(parseVCF(vcf)[0]).toMatchObject({ Phone: '111; 222', Email: 'a@x.com; b@x.com' });
  });

  it('reads several contacts and ignores lowercase property names consistently', () => {
    const vcf = ['BEGIN:VCARD', 'fn:A', 'END:VCARD', 'BEGIN:VCARD', 'FN:B', 'END:VCARD'].join('\n');
    expect(parseVCF(vcf).map((c) => c['Full Name'])).toEqual(['A', 'B']);
  });

  it('returns no contact for a file without vCards', () => {
    expect(parseVCF('hello')).toEqual([]);
  });
});

describe('toCSV', () => {
  it('quotes every value and escapes quotes', () => {
    expect(toCSV([{ 'Full Name': 'Ana "Nina"', 'Phone': '1' }, { Email: 'e@x.com' }])).toBe(
      ['Full Name,Phone,Email', '"Ana ""Nina""","1",""', '"","","e@x.com"'].join('\n'),
    );
  });

  it('is empty without contacts', () => {
    expect(toCSV([])).toBe('');
  });
});

describe('convertVcfToCsv', () => {
  it('turns a .vcf file into a .csv file with a BOM so spreadsheets read the accents', async () => {
    const file = new File(['BEGIN:VCARD\nFN:Conceição\nEND:VCARD'], 'contatos.vcf', { type: 'text/vcard' });
    const out = await convertVcfToCsv(file);
    expect(out.name).toBe('contatos.csv');
    expect(out.type).toBe('text/csv');
    const bytes = new Uint8Array(await out.arrayBuffer());
    expect(Array.from(bytes.subarray(0, 3))).toEqual([0xEF, 0xBB, 0xBF]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('Full Name\n"Conceição"');
  });

  it('throws NoContactsError when the file has no contact', async () => {
    await expect(convertVcfToCsv(new File(['nada'], 'x.vcf'))).rejects.toThrow('no contacts');
  });
});
