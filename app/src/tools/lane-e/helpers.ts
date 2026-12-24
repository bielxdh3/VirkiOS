import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { type Page, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export const file = (name: string, content: string | Uint8Array, mimeType = 'application/octet-stream') => ({
  name,
  mimeType,
  buffer: Buffer.from(content),
});

export async function upload(page: Page, files: ReturnType<typeof file> | ReturnType<typeof file>[], index = 0) {
  const input = page.locator('[data-test="file-upload"] input[type="file"]').nth(index);
  await expect(input).toBeAttached();
  await input.setInputFiles(files);
}

export async function download(page: Page, action: () => Promise<unknown>) {
  const [result] = await Promise.all([page.waitForEvent('download'), action()]);
  return { name: result.suggestedFilename(), bytes: await readFile(await result.path()) };
}

export async function pdfWithPages(...texts: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of texts) {
    pdf.addPage([300, 300]).drawText(text, { x: 30, y: 250, size: 18, font });
  }
  return Buffer.from(await pdf.save());
}

export async function readPdf(bytes: Uint8Array, password?: string) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), password }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const content = await (await pdf.getPage(number)).getTextContent();
    pages.push(content.items.map(item => ('str' in item ? item.str : '')).join(''));
  }
  const permissions = await pdf.getPermissions();
  await pdf.destroy();
  return { pages, permissions: permissions ? [...permissions].sort((a, b) => a - b) : null };
}
