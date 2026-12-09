import Markdown from '~icons/tabler/markdown';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { BadPptxError, pptxToMarkdown } from './pptx';
import { NoTextError, pdfToMarkdown } from './pdf';

const isPptx = (file: File) => /\.pptx$/i.test(file.name);

// MarkItDown-style converter. DOCX, XLSX, HTML and EPUB are left to the tools that already do them well
// (docx-to-markdown, excel-to-data, html-to-markdown, epub-to-markdown).
export const tool = defineVkTool({
  id: 'to-markdown',
  template: 'arquivos',
  category: 'Markdown',
  icon: Markdown,
  keywords: ['markdown', 'md', 'pdf', 'pptx', 'powerpoint', 'slides', 'markitdown', 'converter', 'apresentação'],
  // Written for Virki; the idea comes from Microsoft MarkItDown (MIT), whose code is not used.
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: [], ext: ['.pdf', '.pptx'] },
  options: [],
  errors: ['no-text', 'bad-pdf', 'bad-pptx'],
  run: async ({ id, file, password }, _opts, ctx) => {
    const name = `${file!.name.replace(/\.[^.]+$/, '')}.md`;
    try {
      const markdown = isPptx(file!) ? await pptxToMarkdown(file!) : await pdfToMarkdown(file!, { password, signal: ctx.signal, progress: ctx.progress });
      const blob = new File([markdown], name, { type: 'text/markdown' });
      return { id, status: 'ok', blob, name, bytesBefore: file!.size, bytesAfter: blob.size };
    }
    catch (error) {
      if ((error as Error)?.name === 'PasswordException') {
        return password ? { id, status: 'locked', error: { code: 'wrong-password' } } : { id, status: 'locked' };
      }
      if (error instanceof NoTextError) {
        return { id, status: 'error', error: { code: 'no-text' } };
      }
      return { id, status: 'error', error: { code: error instanceof BadPptxError ? 'bad-pptx' : 'bad-pdf', details: String(error) } };
    }
  },
});
