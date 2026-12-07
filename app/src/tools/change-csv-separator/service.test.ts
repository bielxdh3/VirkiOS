// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/change-csv-separator/change-csv-separator.service.test.ts
import { expect, describe, it } from 'vitest';
import { changeCsvSeparator } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';
import type { InitialValuesType } from './service';

describe('changeCsvSeparator', () => {
  it('should change the separator from comma to semicolon', () => {
    const inputCsv = 'name,age,city\nJohn,30,New York';
    const options: InitialValuesType = {
      inputSeparator: ',',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('name;age;city\nJohn;30;New York');
  });

  it('should handle empty input gracefully', () => {
    const inputCsv = '';
    const options: InitialValuesType = {
      inputSeparator: ',',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('');
  });

  it('should not modify the CSV if the separator is already correct', () => {
    const inputCsv = 'name;age;city\nJohn;30;New York';
    const options: InitialValuesType = {
      inputSeparator: ';',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe(inputCsv);
  });

  it('should handle custom separators', () => {
    const inputCsv = 'name|age|city\nJohn|30|New York';
    const options: InitialValuesType = {
      inputSeparator: '|',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('name;age;city\nJohn;30;New York');
  });

  it('should quote all output values', () => {
    const inputCsv = 'name|age|city\nJohn|30|New York';
    const options: InitialValuesType = {
      inputSeparator: '|',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: true,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('"name";"age";"city"\n"John";"30";"New York"');
  });

  it('should remove quotes from input values', () => {
    const inputCsv = '"name"|"age"|"city"\n"John"|"30"|"New York"';
    const options: InitialValuesType = {
      inputSeparator: '|',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: false,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('name;age;city\nJohn;30;New York');
  });

  it('should handle emptylines', () => {
    const inputCsv = '"name"|"age"|"city"\n\n"John"|"30"|"New York"';
    const options: InitialValuesType = {
      inputSeparator: '|',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: true,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('name;age;city\nJohn;30;New York');
  });

  it('should handle emptylines', () => {
    const inputCsv = '"name"|"age"|"city"\n\n"John"|"30"|"New York"';
    const options: InitialValuesType = {
      inputSeparator: '|',
      inputQuoteCharacter: '"',
      commentCharacter: '#',
      emptyLines: true,
      outputSeparator: ';',
      outputQuoteAll: false,
      OutputQuoteCharacter: '"'
    };
    const result = changeCsvSeparator(inputCsv, options);
    expect(result).toBe('name;age;city\nJohn;30;New York');
  });
});

describe('change-csv-separator tool', () => {
  const tool = () => registeredTool('change-csv-separator');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['inputSeparator', 'text', ','],
      ['inputQuoteCharacter', 'text', '"'],
      ['commentCharacter', 'text', '#'],
      ['emptyLines', 'toggle', false],
      ['outputSeparator', 'text', ';'],
      ['outputQuoteAll', 'toggle', false],
      ['OutputQuoteCharacter', 'text', '"'],
    ]);
  });

  it('run changes the separator with the default options', async () => {
    expect(await tool().run('a,b\n1,2')).toEqual(ok('a;b\n1;2'));
  });
});
