// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/insert-csv-columns/insert-csv-columns.service.test.ts
import { describe, it, expect } from 'vitest';
import { main } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';
import type { InitialValuesType } from './service';

describe('main function', () => {
  const baseOptions: Omit<InitialValuesType, 'csvToInsert'> = {
    commentCharacter: '#',
    separator: ',',
    quoteChar: '"',
    insertingPosition: 'append',
    customFill: false,
    customFillValue: '',
    customPostionOptions: 'headerName',
    headerName: 'age',
    rowNumber: 1
  };

  const originalCsv = `name,age\nAlice,30\nBob,25`;

  it('should return empty string if input or csvToInsert is empty', () => {
    expect(main('', { ...baseOptions, csvToInsert: '' })).toBe('');
    expect(main(originalCsv, { ...baseOptions, csvToInsert: '' })).toBe('');
  });

  it('should append columns at the end', () => {
    const csvToInsert = `email\nalice@mail.com\nbob@mail.com`;
    const result = main(originalCsv, {
      ...baseOptions,
      insertingPosition: 'append',
      csvToInsert
    });
    expect(result).toBe(
      'name,age,email\nAlice,30,alice@mail.com\nBob,25,bob@mail.com'
    );
  });

  it('should prepend columns at the beginning', () => {
    const csvToInsert = `email\nalice@mail.com\nbob@mail.com`;
    const result = main(originalCsv, {
      ...baseOptions,
      insertingPosition: 'prepend',
      csvToInsert
    });
    expect(result).toBe(
      'email,name,age\nalice@mail.com,Alice,30\nbob@mail.com,Bob,25'
    );
  });

  it('should insert columns after a header name', () => {
    const csvToInsert = `email\nalice@mail.com\nbob@mail.com`;
    const result = main(originalCsv, {
      ...baseOptions,
      insertingPosition: 'custom',
      customPostionOptions: 'headerName',
      headerName: 'name',
      csvToInsert
    });
    expect(result).toBe(
      'name,email,age\nAlice,alice@mail.com,30\nBob,bob@mail.com,25'
    );
  });

  it('should insert columns after a row number (column index)', () => {
    const csvToInsert = `email\nalice@mail.com\nbob@mail.com`;
    const result = main(originalCsv, {
      ...baseOptions,
      insertingPosition: 'custom',
      customPostionOptions: 'rowNumber',
      rowNumber: 0,
      csvToInsert
    });
    expect(result).toBe(
      'email,name,age\nalice@mail.com,Alice,30\nbob@mail.com,Bob,25'
    );
  });

  it('should handle missing values and fill with empty string by default', () => {
    const csv = `name\nAlice\nBob`;
    const csvToInsert = `email\nalice@mail.com\n`; // second row is missing
    const result = main(csv, {
      ...baseOptions,
      insertingPosition: 'append',
      csvToInsert
    });
    expect(result).toBe('name,email\nAlice,alice@mail.com\nBob,');
  });
});

describe('insert-csv-columns tool', () => {
  const tool = () => registeredTool('insert-csv-columns');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['csvToInsert', 'textarea', ''],
      ['separator', 'text', ','],
      ['quoteChar', 'text', '"'],
      ['commentCharacter', 'text', '#'],
      ['customFill', 'toggle', false],
      ['customFillValue', 'text', ''],
      ['insertingPosition', 'segmented', 'append'],
      ['customPostionOptions', 'segmented', 'headerName'],
      ['headerName', 'text', ''],
      ['rowNumber', 'number', 1],
    ]);
  });

  it('run appends the new column with the default options', async () => {
    expect(await tool().run('a\n1', { csvToInsert: 'b\n2' })).toEqual(ok('a,b\n1,2'));
  });

  it('a fill value typed and then switched off is not used', async () => {
    expect(await tool().run('a\n1\n3', { csvToInsert: 'b\n2', customFill: false, customFillValue: 'z' })).toEqual(ok('a,b\n1,2\n3,'));
  });

  it('input or new columns with only comments give a result without failing', async () => {
    expect(await tool().run('# nothing', { csvToInsert: 'b' })).toEqual(ok(''));
    expect(await tool().run('a\n1', { csvToInsert: '# nothing' })).toEqual(ok('a\n1'));
  });
});

describe('insert-csv-columns when there is nothing it can insert', () => {
  const tool = () => registeredTool('insert-csv-columns');
  const byName = { csvToInsert: 'Year\n1990', insertingPosition: 'custom', customPostionOptions: 'headerName' };

  it.each(['model', ''])('a column name that is not in the first row ("%s") is explained', async (headerName) => {
    expect(await tool().run('Brand,Model\nFiat,Uno', { ...byName, headerName })).toMatchObject({ status: 'error', error: { code: 'unknown-column' } });
    expect(tool().config.errors).toContain('unknown-column');
  });

  it('finds the name below a comment line, and ignores it when inserting by position', async () => {
    expect(await tool().run('# cars\nBrand,Model\nFiat,Uno', { ...byName, headerName: 'Model' })).toMatchObject({ status: 'ok', text: 'Brand,Model,Year\nFiat,Uno,1990' });
    expect(await tool().run('Brand\nFiat', { ...byName, customPostionOptions: 'rowNumber', headerName: 'zzz' })).toMatchObject({ status: 'ok' });
  });

  it('no columns typed to insert is explained', async () => {
    expect(await tool().run('a\n1', { csvToInsert: '  ' })).toMatchObject({ status: 'error', error: { code: 'nothing-to-insert' } });
    expect(tool().config.errors).toContain('nothing-to-insert');
  });
});
