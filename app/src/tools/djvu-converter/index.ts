import Book from '~icons/tabler/book';
import { wasmSimd128Supported } from 'djvu-rs';
import scalarWasm from '../../../node_modules/djvu-rs/scalar/djvu_rs_bg.wasm?url';
import simdWasm from '../../../node_modules/djvu-rs/simd128/djvu_rs_bg.wasm?url';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { EngineLoadError, PageTooBigError, UnreadableDjvuError, convertDjvu } from './service';
import type { DjvuOutput } from './service';

export const tool = defineVkTool({
  id: 'djvu-converter',
  template: 'arquivos',
  category: 'Images',
  icon: Book,
  keywords: ['djvu', 'djv', 'pdf', 'png', 'scan', 'livro', 'book', 'convert', 'converter'],
  source: { original: 'https://github.com/matyushkin/djvu-rs/tree/v0.46.0', license: 'GPL-3.0' },
  accept: { mime: ['image/vnd.djvu', 'image/x-djvu'], ext: ['.djvu', '.djv'] },
  options: [
    { kind: 'segmented', key: 'output', values: ['pdf', 'png'], default: 'pdf' },
    { kind: 'segmented', key: 'dpi', values: ['100', '150', '300'], default: '150' },
  ],
  errors: ['unreadable', 'too-big', 'engine'],
  run: async ({ id, file }, opts, ctx) => {
    try {
      const out = await convertDjvu(file!, { output: opts.output as DjvuOutput, dpi: Number(opts.dpi) || 150, wasm: wasmSimd128Supported() ? simdWasm : scalarWasm, signal: ctx.signal, progress: ctx.progress });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof EngineLoadError) {
        return { id, status: 'error', error: { code: 'engine', details: String(error.cause) } };
      }
      if (error instanceof PageTooBigError) {
        return { id, status: 'error', error: { code: 'too-big' } };
      }
      if (error instanceof UnreadableDjvuError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
