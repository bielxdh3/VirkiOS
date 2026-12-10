import FileTypePdf from '~icons/tabler/file-type-pdf';
import gsWasmUrl from 'ghostscript-wasm-esm/gs.wasm?url';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { UnreadablePostscriptError, convertPostscript } from './service';
import type { PostscriptOutput } from './service';

export const tool = defineVkTool({
  id: 'postscript-converter',
  template: 'arquivos',
  category: 'PDF',
  icon: FileTypePdf,
  keywords: ['postscript', 'ps', 'eps', 'ghostscript', 'pdf', 'png', 'vector', 'vetor', 'convert', 'converter'],
  source: { original: 'https://github.com/sharevb/ghostscript-wasm-esm', license: 'GPL-3.0' },
  accept: { mime: ['application/postscript', 'application/eps', 'image/eps'], ext: ['.ps', '.eps', '.epsf', '.epsi'] },
  options: [
    { kind: 'segmented', key: 'output', values: ['pdf', 'png'], default: 'pdf' },
    { kind: 'segmented', key: 'dpi', values: ['100', '150', '300'], default: '150' },
  ],
  errors: ['unreadable', 'timeout'],
  run: async ({ id, file }, opts, ctx) => {
    try {
      const out = await convertPostscript(file!, { output: opts.output as PostscriptOutput, dpi: Number(opts.dpi) || 150, wasm: gsWasmUrl, signal: ctx.signal });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof UnreadablePostscriptError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      if ((error as Error)?.name === 'TimeoutError') {
        return { id, status: 'error', error: { code: 'timeout' } };
      }
      throw error;
    }
  },
});
