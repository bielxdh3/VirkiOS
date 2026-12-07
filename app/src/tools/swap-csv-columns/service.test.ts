// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/swap-csv-columns/swap-csv-columns.service.test.ts
import { describe, it, expect } from 'vitest';
import type { InitialValuesType } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';
import { csvColumnsSwap } from './service';

describe('csvColumnsSwap', () => {
  it('should swap columns by position', () => {
    const input = 'A,B,C\n1,2,3\n4,5,6';

    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '1', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };

    const result = csvColumnsSwap(input, options);
    expect(result).toBe('C,B,A\n3,2,1\n6,5,4');
  });

  it('should swap columns by header', () => {
    const input = 'A,B,C\n1,2,3\n4,5,6';
    const options: InitialValuesType = {
      fromPositionStatus: false, // fromPositionStatus
      fromPosition: '', // fromPosition
      toPositionStatus: false, // toPositionStatus
      toPosition: '', // toPosition
      fromHeader: 'A', // fromHeader
      toHeader: 'C', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    const result = csvColumnsSwap(input, options);
    expect(result).toBe('C,B,A\n3,2,1\n6,5,4');
  });

  it('should fill missing values with custom filler', () => {
    const input = 'A,B,C\n1,2\n4';
    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '1', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: false, // dataCompletion
      customFiller: 'X', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    const result = csvColumnsSwap(input, options);
    expect(result).toBe('C,B,A\nX,2,1\nX,X,4');
  });

  it('should skip filling missing values', () => {
    const input = 'A,B,C\n1,2\n4';
    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '1', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    const result = csvColumnsSwap(input, options);
    expect(result).toBe('C,B,A\n,2,1\n,,4');
  });

  it('should throw an error for invalid column positions', () => {
    const input = 'A,B,C\n1,2,3\n4,5,6';
    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '0', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    expect(() => csvColumnsSwap(input, options)).toThrow(
      'Invalid column positions. Check headers or positions.'
    );
  });

  it('should handle empty input gracefully', () => {
    const input = '';
    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '1', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: false, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    const result = csvColumnsSwap(input, options);
    expect(result).toBe('');
  });

  it('should remove comments if deleteComment is true', () => {
    const input = '# Comment\nA,B,C\n1,2,3\n4,5,6';
    const options: InitialValuesType = {
      fromPositionStatus: true, // fromPositionStatus
      fromPosition: '1', // fromPosition
      toPositionStatus: true, // toPositionStatus
      toPosition: '3', // toPosition
      fromHeader: '', // fromHeader
      toHeader: '', // toHeader
      emptyValuesFilling: true, // dataCompletion
      customFiller: '', // customFiller
      deleteComment: true, // deleteComment
      commentCharacter: '#', // commentCharacter
      emptyLines: true // emptyLines
    };
    const result = csvColumnsSwap(input, options);
    expect(result).toBe('C,B,A\n3,2,1\n6,5,4');
  });
});

describe('swap-csv-columns tool', () => {
  const tool = () => registeredTool('swap-csv-columns');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['fromPositionStatus', 'toggle', true],
      ['fromPosition', 'number', 1],
      ['fromHeader', 'text', ''],
      ['toPositionStatus', 'toggle', true],
      ['toPosition', 'number', 2],
      ['toHeader', 'text', ''],
      ['emptyValuesFilling', 'toggle', true],
      ['customFiller', 'text', ''],
      ['deleteComment', 'toggle', true],
      ['commentCharacter', 'text', '#'],
      ['emptyLines', 'toggle', true],
    ]);
  });

  it('run swaps the first two columns with the default options', async () => {
    expect(await tool().run('a,b\n1,2')).toEqual(ok('b,a\n2,1'));
  });

  it('a column that does not exist is explained', async () => {
    expect(await tool().run('a,b', { fromHeader: 'z', fromPositionStatus: false })).toMatchObject({ status: 'error', error: { code: 'unknown-column' } });
    expect(await tool().run('a,b', { fromPosition: null })).toMatchObject({ status: 'error', error: { code: 'unknown-column' } });
    expect(await tool().run('a,b', { toPosition: 3 })).toMatchObject({ status: 'error', error: { code: 'out-of-range', details: 'There are only 2 columns' } });
  });

  it('input with only comments gives an empty result', async () => {
    expect(await tool().run('# nothing')).toEqual(ok(''));
  });
});

describe('swap-csv-columns positions', () => {
  it.each([{ fromPosition: 1.5 }, { toPosition: 1.5 }])('a decimal position is refused instead of erasing a column (%o)', async (opts) => {
    expect(await registeredTool('swap-csv-columns').run('a,b', opts)).toMatchObject({ status: 'error', error: { code: 'unknown-column' } });
  });
});
