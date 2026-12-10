// Browser adapter: draws the cleaned HTML off-screen in a sandboxed frame and turns it into a picture.
import { PAGE_HEIGHT, PAGE_WIDTH, type PagePng, pageSlices, safeScale, sanitizeForRender } from './service';

const CSP = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">';

async function drawCanvas(html: string): Promise<{ canvas: HTMLCanvasElement; scale: number }> {
  const domtoimage = (await import('dom-to-image-more')).default as unknown as { toCanvas: (node: Node, options: object) => Promise<HTMLCanvasElement> };
  const frame = document.createElement('iframe');
  // No allow-scripts: nothing inside can run.
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_WIDTH}px;height:${PAGE_HEIGHT}px;border:0;`;
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8">${CSP}<style>body{margin:0;padding:24px;background:#fff;color:#000;font-family:sans-serif;box-sizing:border-box;width:${PAGE_WIDTH}px}</style></head><body>${sanitizeForRender(html)}</body></html>`;
  document.body.appendChild(frame);
  try {
    await new Promise<void>((resolve, reject) => {
      frame.onload = () => resolve();
      frame.onerror = () => reject(new Error('frame'));
    });
    const body = frame.contentDocument!.body;
    const height = Math.max(body.scrollHeight, 1);
    // A very tall page is drawn smaller so the canvas stays inside what the browser can make.
    const scale = safeScale(height);
    return { canvas: await domtoimage.toCanvas(body, { width: PAGE_WIDTH, height, scale, bgcolor: '#ffffff' }), scale };
  }
  finally {
    frame.remove();
  }
}

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));

export async function renderHtmlToPng(html: string): Promise<Blob> {
  return toBlob((await drawCanvas(html)).canvas);
}

export async function renderHtmlToPages(html: string): Promise<PagePng[]> {
  const { canvas, scale } = await drawCanvas(html);
  const pages: PagePng[] = [];
  for (const slice of pageSlices(canvas.height, PAGE_HEIGHT * scale)) {
    const part = document.createElement('canvas');
    part.width = canvas.width;
    part.height = slice.height;
    part.getContext('2d')!.drawImage(canvas, 0, slice.y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
    pages.push({ bytes: new Uint8Array(await (await toBlob(part)).arrayBuffer()), width: part.width, height: part.height });
  }
  return pages;
}
