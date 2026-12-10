import Typography from '~icons/tabler/typography';
import woff2Wasm from '../../../node_modules/fonteditor-core/woff2/woff2.wasm?url';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { type FontTarget, convertFont } from './service';

export const tool = defineVkTool({
  id: 'font-converter',
  template: 'arquivos',
  category: 'Web',
  icon: Typography,
  keywords: ['font', 'fonte', 'ttf', 'otf', 'woff', 'woff2', 'convert', 'converter', 'tipografia'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['font/ttf', 'font/otf', 'font/woff', 'font/woff2', 'application/font-woff', 'application/x-font-ttf', 'application/x-font-otf'], ext: ['.ttf', '.otf', '.woff', '.woff2'] },
  options: [{ kind: 'segmented', key: 'outputFormat', values: ['ttf', 'woff', 'woff2'], default: 'woff2' }],
  errors: ['unreadable'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertFont(file!, opts.outputFormat as FontTarget, { wasm: woff2Wasm });
      return out === 'same' ? { id, status: 'same', blob: file, name: file!.name } : { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error).name === 'UnreadableFontError') {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error) } };
      }
      throw error;
    }
  },
});
