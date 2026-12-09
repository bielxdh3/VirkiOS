import FileTypePdf from '~icons/tabler/file-type-pdf';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { NoTextError, convertPdfToMarkdown } from './service';

export const tool = defineVkTool({
  id: 'pdf-to-markdown',
  template: 'arquivos',
  category: 'Markdown',
  icon: FileTypePdf,
  keywords: ['pdf', 'markdown', 'md', 'convert', 'converter', 'texto', 'extrair'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['application/pdf'], ext: ['.pdf'] },
  options: [],
  errors: ['no-text', 'bad-pdf'],
  run: async ({ id, file, password }, _opts, ctx) => {
    try {
      const out = await convertPdfToMarkdown(file!, { password, signal: ctx.signal, progress: ctx.progress });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if ((error as Error)?.name === 'PasswordException') {
        return password ? { id, status: 'locked', error: { code: 'wrong-password' } } : { id, status: 'locked' };
      }
      if ((error as Error)?.name === 'AbortError') {
        throw error;
      }
      return { id, status: 'error', error: { code: error instanceof NoTextError ? 'no-text' : 'bad-pdf', details: String(error) } };
    }
  },
});
