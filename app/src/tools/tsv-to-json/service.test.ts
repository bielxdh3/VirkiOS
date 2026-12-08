// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: exampleCards of src/pages/tools/csv/tsv-to-json/index.tsx (the original has no test)
import { describe, expect, it } from 'vitest';
import { type InitialValuesType, convertTsvToJson } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';

const defaults: InitialValuesType = {
  delimiter: '\t',
  quote: '"',
  comment: '#',
  useHeaders: true,
  skipEmptyLines: true,
  dynamicTypes: true,
  indentationType: 'space',
  spacesCount: 2,
};

describe('convertTsvToJson', () => {
  it('turns TSV into an indented array of objects', () => {
    const input = 'name\tage\tcity\nJohn\t30\tNew York\nAlice\t25\tLondon';
    expect(convertTsvToJson(input, defaults)).toBe(
      JSON.stringify([{ name: 'John', age: 30, city: 'New York' }, { name: 'Alice', age: 25, city: 'London' }], null, 2),
    );
  });

  it('minifies without headers and skips comments', () => {
    const input = 'Square\tTriangle\tCircle\nCube\tCone\tSphere\n#Oval';
    expect(convertTsvToJson(input, { ...defaults, useHeaders: false, indentationType: 'none' })).toBe(
      '[["Square","Triangle","Circle"],["Cube","Cone","Sphere"]]',
    );
  });

  it('skips empty lines', () => {
    const input = 'item\tmaterial\tquantity\n\n\nHat\tWool\t3\n\nTable\tWood\t1';
    expect(JSON.parse(convertTsvToJson(input, defaults))).toEqual([
      { item: 'Hat', material: 'Wool', quantity: 3 },
      { item: 'Table', material: 'Wood', quantity: 1 },
    ]);
  });

  it('indents with tabs', () => {
    expect(convertTsvToJson('a\n1', { ...defaults, indentationType: 'tab' })).toBe('[\n\t{\n\t\t"a": 1\n\t}\n]');
  });
});

describe('tsv-to-json tool', () => {
  const tool = () => registeredTool('tsv-to-json');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['delimiter', 'text', '\\t'],
      ['quote', 'text', '"'],
      ['comment', 'text', '#'],
      ['useHeaders', 'toggle', true],
      ['skipEmptyLines', 'toggle', true],
      ['dynamicTypes', 'toggle', true],
      ['indentationType', 'segmented', 'space'],
      ['spacesCount', 'number', 2],
    ]);
  });

  it('run reads \\t in the separator field as a tab', async () => {
    expect(await tool().run('a\tb\n1\t2', { indentationType: 'none' })).toEqual(ok('[{"a":1,"b":2}]'));
  });

  it('run accepts another separator', async () => {
    expect(await tool().run('a;b\n1;2', { delimiter: ';', indentationType: 'none' })).toEqual(ok('[{"a":1,"b":2}]'));
  });

  it('run keeps the rows when the comment field is cleared', async () => {
    expect(await tool().run('name\tage\nAlice\t30', { comment: '', indentationType: 'none' })).toEqual(
      ok('[{"name":"Alice","age":30}]'),
    );
  });
});

describe('tsv-to-json with rows and separators the original did not handle', () => {
  it('a row with fewer columns than the header leaves out the missing keys', () => {
    expect(JSON.parse(convertTsvToJson('name\tage\nJohn\nAlice\t25', defaults))).toEqual([{ name: 'John' }, { name: 'Alice', age: 25 }]);
  });

  it.each(['^', '\\', ']', '-'])('keeps the rows when the separator is %s', (delimiter) => {
    const input = `a${delimiter}b\n1${delimiter}2\n${delimiter}`;
    expect(convertTsvToJson(input, { ...defaults, delimiter, indentationType: 'none' })).toBe('[{"a":1,"b":2}]');
  });
});

describe('tsv-to-json with an empty comment marker (Codex finding on #27)', () => {
  it('keeps every row when the comment marker is cleared', () => {
    expect(JSON.parse(convertTsvToJson('name\tage\nAlice\t30', { ...defaults, comment: '' }))).toEqual([{ name: 'Alice', age: 30 }]);
  });

  it('still drops lines that start with a set comment marker', () => {
    expect(convertTsvToJson('name\n#skip\nAlice', { ...defaults, indentationType: 'none' })).toBe('[{"name":"Alice"}]');
  });
});
