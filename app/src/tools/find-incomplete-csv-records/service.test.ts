// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: exampleCards of src/pages/tools/csv/find-incomplete-csv-records/index.tsx (the original has no test)
import { describe, expect, it } from 'vitest';
import { createApp } from 'vue';
import { i18nPlugin, loadLocaleMessages } from '@/plugins/i18n.plugin';
import { type InitialValuesType, findIncompleteCsvRecords } from './service';
import './index';
import { registeredTool } from '../_omni-utils/csv-test-tool';

const defaults: InitialValuesType = {
  csvSeparator: ',',
  quoteCharacter: '"',
  commentCharacter: '#',
  emptyLines: true,
  emptyValues: true,
  messageLimit: false,
  messageNumber: 10,
};

describe('findIncompleteCsvRecords', () => {
  it('says a complete CSV is complete', () => {
    const input = 'name,surname,dob\nJohn,Warner,1990-05-15\nLily,Meadows,1985-12-20';
    expect(findIncompleteCsvRecords(input, defaults)).toBe('The Csv input is complete.');
  });

  it('lists the missing columns', () => {
    const input = 'City,Time Zone,Standard Time\nLondon,UTC+00:00,GMT\nChicago,UTC-06:00\nTokyo,UTC+09:00,JST\nSydney\nBerlin,UTC+01:00,CET';
    expect(findIncompleteCsvRecords(input, { ...defaults, emptyValues: false, messageLimit: true })).toBe(
      'Title: Found missing column(s) on line 3\nMessage: Line 3 has 1 missing column(s).\n\nTitle: Found missing column(s) on line 5\nMessage: Line 5 has 2 missing column(s).',
    );
  });

  it('lists empty and missing values', () => {
    const input = 'Abbreviation;Constellation;Main stars\n\nCas;Cassiopeia;5\nCep;Cepheus;7\n;Andromeda;16\n\nCyg;;\nDel;Delphinus';
    expect(findIncompleteCsvRecords(input, { ...defaults, csvSeparator: ';', messageLimit: true })).toBe(
      'Title: Found missing values on line 4\nMessage: Empty values on line 4: column 1.\n\nTitle: Found missing values on line 5\nMessage: Empty values on line 5: column 2, column 3.\n\nTitle: Found missing column(s) on line 6\nMessage: Line 6 has 1 missing column(s).',
    );
  });

  it('limits the number of messages', () => {
    expect(findIncompleteCsvRecords('a,b\n1\n2', { ...defaults, messageLimit: true, messageNumber: 1 })).toBe(
      'Title: Found missing column(s) on line 2\nMessage: Line 2 has 1 missing column(s).',
    );
  });

  it('refuses a limit below 1', () => {
    expect(() => findIncompleteCsvRecords('a,b', { ...defaults, messageLimit: true, messageNumber: 0 })).toThrow('Message number must be greater than 0');
  });
});

describe('find-incomplete-csv-records tool', () => {
  const tool = () => registeredTool('find-incomplete-csv-records');
  const ok = (text: string) => ({ id: 'texto', status: 'ok', text });

  it('uses the text template with the original options and defaults, in order', () => {
    expect(tool().config.template).toBe('texto');
    expect(tool().options()).toEqual([
      ['csvSeparator', 'text', ','],
      ['quoteCharacter', 'text', '"'],
      ['commentCharacter', 'text', '#'],
      ['emptyLines', 'toggle', true],
      ['emptyValues', 'toggle', true],
      ['messageLimit', 'toggle', false],
      ['messageNumber', 'number', 10],
    ]);
  });

  it('run checks with the default options', async () => {
    expect(await tool().run('a,b\n1,2')).toEqual(ok('The Csv input is complete.'));
  });

  it('a limit below 1 is explained', async () => {
    expect(await tool().run('a,b', { messageLimit: true, messageNumber: null })).toMatchObject({ status: 'error', error: { code: 'message-number' } });
  });
});

describe('find-incomplete-csv-records report language', () => {
  const input = 'a,b\n\n1\n,2';
  const run = () => registeredTool('find-incomplete-csv-records').run(input, { emptyLines: false });

  it('points out empty lines when they are not deleted', async () => {
    expect(await run()).toMatchObject({
      text: 'Title: Missing Line\nMessage: Line 2 is empty.\n\nTitle: Found missing column(s) on line 3\nMessage: Line 3 has 1 missing column(s).\n\nTitle: Found missing values on line 4\nMessage: Empty values on line 4: column 1.',
    });
  });

  it('writes the whole report in Portuguese on the pt screen', async () => {
    const app = createApp({});
    app.use(i18nPlugin);
    const i18n = app.config.globalProperties.$i18n as unknown as { locale: string };
    await loadLocaleMessages('pt');
    i18n.locale = 'pt';
    try {
      expect(await run()).toMatchObject({
        text: 'Título: Linha vazia\nMensagem: A linha 2 está vazia.\n\nTítulo: Colunas faltando na linha 3\nMensagem: Faltam colunas na linha 3: 1.\n\nTítulo: Campos vazios na linha 4\nMensagem: Campos vazios na linha 4: coluna 1.',
      });
      expect(await registeredTool('find-incomplete-csv-records').run('a,b\n1,2')).toMatchObject({ text: 'O CSV está completo.' });
    }
    finally {
      i18n.locale = 'en';
    }
  }, 60_000);
});
