import Braces from '~icons/tabler/braces';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type InitialValuesType, convertTsvToJson } from './service';

export const tool = defineVkTool({
  id: 'tsv-to-json',
  template: 'texto',
  category: 'Data',
  icon: Braces,
  keywords: ['tsv', 'json', 'convert', 'tabular', 'converter', 'tabela'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/tsv-to-json',
    license: 'MIT',
  },
  options: [
    // A real tab would look like an empty field, so the field shows it as \t.
    { kind: 'text', key: 'delimiter', default: '\\t' },
    { kind: 'text', key: 'quote', default: '"' },
    { kind: 'text', key: 'comment', default: '#' },
    { kind: 'toggle', key: 'useHeaders', default: true },
    { kind: 'toggle', key: 'skipEmptyLines', default: true },
    { kind: 'toggle', key: 'dynamicTypes', default: true },
    { kind: 'segmented', key: 'indentationType', values: ['space', 'tab', 'none'], default: 'space' },
    { kind: 'number', key: 'spacesCount', default: 2, min: 0, max: 10 },
  ],
  run: async (input, opts) => {
    const text = input.text ?? '';
    const options = {
      ...(opts as InitialValuesType),
      delimiter: String(opts.delimiter).replace('\\t', '\t'),
      spacesCount: Number(opts.spacesCount),
    };
    return { id: input.id, status: 'ok', text: text.trim() ? convertTsvToJson(text, options) : '' };
  },
});
