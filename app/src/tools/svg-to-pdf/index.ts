import FileTypeSvg from '~icons/tabler/file-type-svg';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { UnreadableSvgError, convertSvgToPdf } from './service';
import type { PdfPage } from './service';

export const tool = defineVkTool({
  id: 'svg-to-pdf',
  template: 'arquivos',
  category: 'PDF',
  icon: FileTypeSvg,
  keywords: ['svg', 'pdf', 'vector', 'vetor', 'logo', 'convert', 'converter'],
  source: { original: 'https://github.com/yWorks/svg2pdf.js/tree/v2.9.0', license: 'GPL-3.0' },
  accept: { mime: ['image/svg+xml'], ext: ['.svg'] },
  options: [{ kind: 'segmented', key: 'page', values: ['fit', 'a4'], default: 'fit' }],
  errors: ['unreadable'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertSvgToPdf(file!, { page: opts.page as PdfPage });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof UnreadableSvgError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
