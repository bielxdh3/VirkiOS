import Book from '~icons/tabler/book';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { getCurrentLocale, translate as t } from '@/plugins/i18n.plugin';
import { EmptyDocumentError, convertToEpub } from './service';

export const tool = defineVkTool({
  id: 'to-epub',
  template: 'arquivos',
  category: 'Markdown',
  icon: Book,
  keywords: ['epub', 'ebook', 'livro digital', 'markdown', 'md', 'txt', 'html', 'docx', 'word', 'convert', 'converter'],
  source: { original: null, license: 'GPL-3.0' },
  accept: {
    mime: ['text/markdown', 'text/plain', 'text/html', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ext: ['.md', '.markdown', '.txt', '.html', '.htm', '.docx'],
  },
  options: [],
  errors: ['empty', 'unreadable'],
  run: async ({ id, file }) => {
    try {
      const out = await convertToEpub(file!, { language: getCurrentLocale(), introTitle: t('tools.to-epub.intro') });
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      return { id, status: 'error', error: { code: error instanceof EmptyDocumentError ? 'empty' : 'unreadable', details: String(error) } };
    }
  },
});
