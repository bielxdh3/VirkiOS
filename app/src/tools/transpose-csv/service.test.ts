// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/transpose-csv/transpose-csv.service.test.ts
import { expect, describe, it } from 'vitest';
import { transposeCSV } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';
import type { InitialValuesType } from './service';

describe('transposeCsv', () => {
  it('should transpose a simple CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: false,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = 'a,b,c\n1,2,3';
    const expectedOutput = 'a,1\nb,2\nc,3';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });

  it('should handle an empty CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: false,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = '';
    const expectedOutput = '';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });

  it('should handle a single row CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: false,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = 'a,b,c';
    const expectedOutput = 'a\nb\nc';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });

  it('should handle a single column CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: false,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = 'a\nb\nc';
    const expectedOutput = 'a,b,c';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });

  it('should handle uneven rows in the CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: true,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = 'a,b\n1,2,3';
    const expectedOutput = 'a,1\nb,2\nx,3';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });

  it('should skip comment in  the CSV', () => {
    const options: InitialValuesType = {
      separator: ',',
      commentCharacter: '#',
      customFill: true,
      customFillValue: 'x',
      quoteChar: '"'
    };
    const input = 'a,b\n1,2\n#c,3\nd,4';
    const expectedOutput = 'a,1,d\nb,2,4';
    const result = transposeCSV(input, options);
    expect(result).toEqual(expectedOutput);
  });
});

describe('transpose-csv tool', () => {
  const tool = () => registeredTool('transpose-csv');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['separator', 'text', ','],
      ['quoteChar', 'text', '"'],
      ['commentCharacter', 'text', '#'],
      ['customFill', 'toggle', false],
      ['customFillValue', 'text', 'x'],
    ]);
  });

  it('run transposes with the default options (missing values stay empty)', async () => {
    expect(await tool().run('a,b\n1')).toEqual(ok('a,1\nb,'));
  });

  it('run fills missing values when asked', async () => {
    expect(await tool().run('a,b\n1', { customFill: true })).toEqual(ok('a,1\nb,x'));
  });

  it('input with only comments gives an empty result', async () => {
    expect(await tool().run('# nothing here')).toEqual(ok(''));
  });
});
