export { openPdf };
export type { OpenPdf };

interface OpenPdf {
  numPages: number;
  /** Draws page `n` (1-based) into the canvas, at most `width` px wide. */
  renderPage: (n: number, canvas: HTMLCanvasElement, width: number) => Promise<void>;
  destroy: () => void;
}

/** Opens a PDF with the project's pdfjs-dist. Loaded on demand, so tools that do not need it do not pay for it. */
async function openPdf(file: File): Promise<OpenPdf> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  return {
    numPages: doc.numPages,
    async renderPage(n, canvas, width) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = width / base.width;
      const viewport = page.getViewport({ scale });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d') as CanvasRenderingContext2D, viewport }).promise;
    },
    destroy: () => void doc.destroy(),
  };
}
