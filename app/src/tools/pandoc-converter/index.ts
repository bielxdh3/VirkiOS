import FileTypography from '~icons/tabler/transform';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { ALL_INPUT_EXTENSIONS, INPUT_FORMATS, OUTPUT_FORMATS } from './formats';
import { PandocEngineError, runPandoc } from './runner';
import { PandocError, UnknownFormatError, convertWithPandoc } from './service';

export const tool = defineVkTool({
  id: 'pandoc-converter',
  template: 'arquivos',
  category: 'Converters',
  icon: FileTypography,
  keywords: ['pandoc', 'markdown', 'html', 'docx', 'epub', 'latex', 'odt', 'rst', 'org', 'converter', 'documento', 'ebook'],
  // The conversion is done by the official pandoc.wasm (GPL-2.0-or-later, https://github.com/jgm/pandoc); this wrapper is Virki's.
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: [], ext: ALL_INPUT_EXTENSIONS },
  engine: 'pandoc',
  errors: ['unknown-format', 'convert-failed', 'engine-failed'],
  options: [
    { kind: 'select', key: 'from', values: ['auto', ...INPUT_FORMATS.map((f) => f.id)], default: 'auto' },
    { kind: 'select', key: 'to', values: OUTPUT_FORMATS.map((f) => f.id), default: 'docx' },
    { kind: 'checkbox', key: 'standalone', default: true },
    { kind: 'checkbox', key: 'noWrap', default: true },
  ],
  run: async ({ id, file }, opts, ctx) => {
    try {
      const out = await convertWithPandoc(file!, { from: String(opts.from), to: String(opts.to), standalone: Boolean(opts.standalone), noWrap: Boolean(opts.noWrap) }, runPandoc, ctx.signal);
      return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
    }
    catch (error) {
      if (error instanceof UnknownFormatError) {
        return { id, status: 'error', error: { code: 'unknown-format' } };
      }
      if (error instanceof PandocError) {
        return { id, status: 'error', error: { code: 'convert-failed', details: error.message } };
      }
      if (error instanceof PandocEngineError) {
        return { id, status: 'error', error: { code: 'engine-failed', details: error.message } };
      }
      throw error;
    }
  },
});
