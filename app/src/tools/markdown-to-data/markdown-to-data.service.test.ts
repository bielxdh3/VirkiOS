import { describe, expect, it } from 'vitest';
import { MarkdownTableError, convertMarkdownTableToData } from './markdown-to-data.service';

const table = [
  '| id | name | info.age | active | rating |',
  '| --- | --- | --- | --- | --- |',
  '| 1 | Alice | 30 | true | 4.5 |',
  '| 2 | Bob | 25 | false | 3.0 |',
].join('\n');

describe('convertMarkdownTableToData', () => {
  it('extracts table rows as string values by default', () => {
    expect(convertMarkdownTableToData(table)).toEqual([
      { id: '1', name: 'Alice', 'info.age': '30', active: 'true', rating: '4.5' },
      { id: '2', name: 'Bob', 'info.age': '25', active: 'false', rating: '3.0' },
    ]);
  });

  it('parses typed values when requested', () => {
    expect(convertMarkdownTableToData(table, { typedValues: true })).toEqual([
      { id: 1, name: 'Alice', 'info.age': 30, active: true, rating: 4.5 },
      { id: 2, name: 'Bob', 'info.age': 25, active: false, rating: 3 },
    ]);
  });

  it('keeps text around a single table', () => {
    expect(convertMarkdownTableToData(`# Report\n\n${table}\n\nNotes here.`)).toEqual([
      { id: '1', name: 'Alice', 'info.age': '30', active: 'true', rating: '4.5' },
      { id: '2', name: 'Bob', 'info.age': '25', active: 'false', rating: '3.0' },
    ]);
  });

  it('reports missing, multiple and empty tables', () => {
    const codeOf = (run: () => unknown) => {
      try {
        run();
        return 'none';
      } catch (error) {
        return error instanceof MarkdownTableError ? error.code : 'other';
      }
    };

    expect(codeOf(() => convertMarkdownTableToData('Just some text'))).toBe('no-table');
    expect(codeOf(() => convertMarkdownTableToData(`${table}\n\n${table}`))).toBe('multiple-tables');
    expect(codeOf(() => convertMarkdownTableToData('| id | name |\n| --- | --- |'))).toBe('no-data-rows');
  });
});