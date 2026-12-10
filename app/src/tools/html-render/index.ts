import Code from '~icons/tabler/code';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { readText } from '@/virki/kit/read-text';
import { pdfFromPages } from './service';

export const tool = defineVkTool({
  id: 'html-render',
  template: 'arquivos',
  category: 'Web',
  icon: Code,
  keywords: ['html', 'pdf', 'png', 'image', 'imagem', 'render', 'screenshot', 'captura', 'converter'],
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: ['text/html'], ext: ['.html', '.htm'] },
  options: [{ kind: 'segmented', key: 'output', values: ['png', 'pdf'], default: 'png' }],
  errors: ['render-failed'],
  run: async ({ id, file }, opts) => {
    const base = file!.name.replace(/\.[^.]+$/, '');
    try {
      const html = await readText(file!);
      const { renderHtmlToPages, renderHtmlToPng } = await import('./render');
      if (opts.output === 'pdf') {
        const pdf = await pdfFromPages(await renderHtmlToPages(html));
        return { id, status: 'ok', blob: new File([pdf as BlobPart], `${base}.pdf`, { type: 'application/pdf' }), name: `${base}.pdf` };
      }
      return { id, status: 'ok', blob: new File([await renderHtmlToPng(html)], `${base}.png`, { type: 'image/png' }), name: `${base}.png` };
    }
    catch (error) {
      return { id, status: 'error', error: { code: 'render-failed', details: String(error) } };
    }
  },
});
