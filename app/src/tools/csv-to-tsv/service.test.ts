// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/csv-to-tsv/csv-to-tsv.service.test.ts
import { describe, it, expect } from 'vitest';
import { csvToTsv } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';

describe('csvToTsv', () => {
  it('should convert CSV to TSV with default settings', () => {
    const input = 'a,b,c\n1,2,3\n4,5,6';
    const result = csvToTsv(input, ',', '"', '', true, false);
    expect(result).toBe('a\tb\tc\n1\t2\t3\n4\t5\t6');
  });

  it('should handle quoted values correctly', () => {
    const input = '"a","b","c"\n"1","2","3"';
    const result = csvToTsv(input, ',', '"', '', true, false);
    expect(result).toBe('a\tb\tc\n1\t2\t3');
  });

  it('should remove comments if commentCharacter is set', () => {
    const input = '#comment\na,b,c\n1,2,3';
    const result = csvToTsv(input, ',', '"', '#', true, false);
    expect(result).toBe('\na\tb\tc\n1\t2\t3');
  });

  it('should remove comments if commentCharacter is set, emptyline set to true', () => {
    const input = '#comment\na,b,c\n1,2,3';
    const result = csvToTsv(input, ',', '"', '#', true, true);
    expect(result).toBe('a\tb\tc\n1\t2\t3');
  });

  it('should remove empty lines if emptyLines is true', () => {
    const input = 'a,b,c\n\n1,2,3\n\n4,5,6';
    const result = csvToTsv(input, ',', '"', '', true, true);
    expect(result).toBe('a\tb\tc\n1\t2\t3\n4\t5\t6');
  });

  it('should not unquote if value is not properly quoted', () => {
    const input = '"a,b,c\n\n1,2,3\n\n4,5,6';
    const result = csvToTsv(input, ',', '"', '', true, true);
    expect(result).toBe('"a\tb\tc\n1\t2\t3\n4\t5\t6');
  });

  it('should unquote if value is properly quoted', () => {
    const input = '"a",b,c\n\n1,"2",3\n\n"4",5,6';
    const result = csvToTsv(input, ',', '"', '', true, true);
    expect(result).toBe('a\tb\tc\n1\t2\t3\n4\t5\t6');
  });

  it('should exclude the header if header is false', () => {
    const input = 'a,b,c\n1,2,3\n4,5,6';
    const result = csvToTsv(input, ',', '"', '', false, false);
    expect(result).toBe('1\t2\t3\n4\t5\t6');
  });

  it('should handle empty input gracefully', () => {
    const input = '';
    const result = csvToTsv(input, ',', '"', '', true, false);
    expect(result).toBe('');
  });

  it('should handle input with only comments and empty lines', () => {
    const input = '#comment\n\n#another comment\n';
    const result = csvToTsv(input, ',', '"', '#', true, true);
    expect(result).toBe('');
  });

  it('should handle custom delimiters', () => {
    const input = 'a|b|c\n1|2|3\n4|5|6';
    const result = csvToTsv(input, '|', '"', '', true, false);
    expect(result).toBe('a\tb\tc\n1\t2\t3\n4\t5\t6');
  });

  it('should handle custom quote characters', () => {
    const input = "'a','b','c'\n'1','2','3'";
    const result = csvToTsv(input, ',', "'", '', true, false);
    expect(result).toBe('a\tb\tc\n1\t2\t3');
  });

  it('should handle mixed quoted and unquoted values', () => {
    const input = '"a",b,"c"\n"1",2,"3"';
    const result = csvToTsv(input, ',', '"', '', true, false);
    expect(result).toBe('a\tb\tc\n1\t2\t3');
  });
});

describe('csv-to-tsv tool', () => {
  const tool = () => registeredTool('csv-to-tsv');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['delimiter', 'text', ','],
      ['quoteCharacter', 'text', '"'],
      ['commentCharacter', 'text', '#'],
      ['header', 'toggle', true],
      ['emptyLines', 'toggle', true],
    ]);
  });

  it('run converts with the default options', async () => {
    expect(await tool().run('"a",b\n\n#c\n1,2')).toEqual(ok('a\tb\n1\t2'));
  });
});

describe('csvToTsv with quoted delimiters (Codex finding on #27)', () => {
  it('keeps a quoted field that contains the delimiter as one column', () => {
    expect(csvToTsv('Alice,"Paris, France"', ',', '"', '', true, false)).toBe('Alice\tParis, France');
  });

  it('unescapes doubled quotes inside a quoted field', () => {
    expect(csvToTsv('"say ""hi""",x', ',', '"', '', true, false)).toBe('say "hi"\tx');
  });

  it('keeps the spaces the file has around each cell', () => {
    expect(csvToTsv('a, b\n1,2', ',', '"', '', true, false)).toBe('a\t b\n1\t2');
  });
});
