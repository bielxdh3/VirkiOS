// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/csv-rows-to-columns/csv-rows-to-columns.service.test.ts
import { describe, it, expect } from 'vitest';
import { csvRowsToColumns } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';

describe('csvRowsToColumns', () => {
  it('should transpose rows to columns', () => {
    const input = 'a,b,c\n1,2,3\nx,y,z';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('a,1,x\nb,2,y\nc,3,z');
  });

  it('keeps a quote inside an unquoted cell and splits the following delimiter', () => {
    const result = csvRowsToColumns('a,6" pipe,b', false, '', '#');
    expect(result).toBe('a\n"6"" pipe"\nb');
  });

  it('keeps commas inside a properly quoted cell', () => {
    const result = csvRowsToColumns('a,"6, pipe",b', false, '', '#');
    expect(result).toBe('a\n"6, pipe"\nb');
  });

  it('should fill empty values with custom filler', () => {
    const input = 'a,b\n1\nx,y,z';
    const result = csvRowsToColumns(input, false, 'FILL', '#');
    expect(result).toBe('a,1,x\nb,FILL,y\nFILL,FILL,z');
  });

  it('should fill empty values with empty strings when emptyValuesFilling is true', () => {
    const input = 'a,b\n1\nx,y,z';
    const result = csvRowsToColumns(input, true, 'FILL', '#');
    expect(result).toBe('a,1,x\nb,,y\n,,z');
  });

  it('should ignore rows starting with the comment character', () => {
    const input = '#comment\n1,2,3\nx,y,z';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('1,x\n2,y\n3,z');
  });

  it('should handle an empty input', () => {
    const input = '';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('');
  });

  it('should handle input with only comments', () => {
    const input = '#comment\n#another comment';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('');
  });

  it('should handle single row input', () => {
    const input = 'a,b,c';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('a\nb\nc');
  });

  it('should handle single column input', () => {
    const input = 'a\nb\nc';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('a,b,c');
  });

  it('should handle this case onlinetools #1', () => {
    const input =
      'Variety,Origin\nArabica,Ethiopia\nRobusta,Africa\nLiberica,Philippines\nMocha,\n//green tea';
    const result = csvRowsToColumns(input, false, '1x', '//');
    expect(result).toBe(
      'Variety,Arabica,Robusta,Liberica,Mocha\nOrigin,Ethiopia,Africa,Philippines,1x'
    );
  });

  it('should remove blank lines', () => {
    const input = 'a,b\n\n1,2\n\nx,y';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('a,1,x\nb,2,y');
  });

  it('should remove lines that contain only whitespace', () => {
    const input = 'a,b\n   \n1,2';
    const result = csvRowsToColumns(input, false, '', '#');
    expect(result).toBe('a,1\nb,2');
  });
});

describe('csv-rows-to-columns tool', () => {
  const tool = () => registeredTool('csv-rows-to-columns');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['emptyValuesFilling', 'toggle', false],
      ['customFiller', 'text', 'x'],
      ['commentCharacter', 'text', '//'],
    ]);
  });

  it('run turns rows into columns with the default options', async () => {
    expect(await tool().run('a,b\n//c\n1')).toEqual(ok('a,1\nb,x'));
  });
});
