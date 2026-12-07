import SwitchHorizontal from '~icons/tabler/switch-horizontal';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type InitialValuesType, csvColumnsSwap } from './service';

export const tool = defineVkTool({
  id: 'swap-csv-columns',
  template: 'texto',
  category: 'Data',
  icon: SwitchHorizontal,
  keywords: ['csv', 'swap', 'columns', 'trocar', 'colunas', 'reordenar'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/csv/swap-csv-columns',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'fromPositionStatus', default: true },
    { kind: 'number', key: 'fromPosition', default: 1, min: 1 },
    { kind: 'text', key: 'fromHeader', default: '' },
    { kind: 'toggle', key: 'toPositionStatus', default: true },
    { kind: 'number', key: 'toPosition', default: 2, min: 1 },
    { kind: 'text', key: 'toHeader', default: '' },
    { kind: 'toggle', key: 'emptyValuesFilling', default: true },
    { kind: 'text', key: 'customFiller', default: '' },
    { kind: 'toggle', key: 'deleteComment', default: true },
    { kind: 'text', key: 'commentCharacter', default: '#' },
    { kind: 'toggle', key: 'emptyLines', default: true },
  ],
  errors: ['unknown-column', 'out-of-range'],
  run: async (input, opts) => {
    const text = input.text ?? '';
    if (!text.trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    const options = {
      ...(opts as InitialValuesType),
      // The service takes the positions as typed text; an emptied number field arrives as null.
      fromPosition: String(opts.fromPosition ?? ''),
      toPosition: String(opts.toPosition ?? ''),
    };
    try {
      return { id: input.id, status: 'ok', text: csvColumnsSwap(text, options) };
    }
    catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      const code = details.startsWith('There are only') ? 'out-of-range' : 'unknown-column';
      return { id: input.id, status: 'error', error: { code, details } };
    }
  },
});
