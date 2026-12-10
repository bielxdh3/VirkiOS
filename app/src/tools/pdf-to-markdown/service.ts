// PDF to Markdown in the browser. The text is read with pdfjs-dist (as pdf-to-epub does); layout.ts rebuilds lines,
// headings and lists from the positions and sizes of the text.
import { type PdfPageItems, itemsToMarkdown } from './layout';

export class NoTextError extends Error {}

export interface PdfToMarkdownOptions {
  password?: string;
  signal?: AbortSignal;
  progress?: (fraction: number) => void;
}

export async function readPdfItems(file: File, { password, signal, progress }: PdfToMarkdownOptions): Promise<PdfPageItems[]> {
  const pdfjs = await import('pdfjs-dist');
  // Outside a browser (the tests) pdfjs finds its own worker.
  if (typeof window !== 'undefined') {
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker?url')).default;
  }
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password });
  try {
    const doc = await loadingTask.promise;
    const pages: PdfPageItems[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      signal?.throwIfAborted();
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      pages.push(
        content.items.flatMap((item) => {
          if (!('str' in item)) {
            return [];
          }
          const [a, b, , , x, y] = item.transform as number[];
          return [{ str: item.str, x, y, size: Math.hypot(a, b) || item.height, width: item.width }];
        }),
      );
      progress?.(i / doc.numPages);
    }
    return pages;
  }
  finally {
    await loadingTask.destroy();
  }
}

export async function convertPdfToMarkdown(file: File, options: PdfToMarkdownOptions = {}): Promise<File> {
  const markdown = itemsToMarkdown(await readPdfItems(file, options));
  // A scanned PDF is only pictures of text.
  if (!markdown.trim()) {
    throw new NoTextError('No text in this PDF');
  }
  return new File([markdown], file.name.replace(/\.pdf$/i, '') + '.md', { type: 'text/markdown' });
}
