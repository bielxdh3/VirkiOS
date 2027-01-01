import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';

let basePortrait: Promise<Buffer> | undefined;

/** A synthetic frontal portrait fixture for the face and cut-out tools. */
export async function laneAPortrait(page: Page, options: { redEyes?: 'strong' | 'mild'; tint?: string } = {}): Promise<Buffer> {
  basePortrait ??= readFile(new URL('./fixtures/lane-a-portrait.png', import.meta.url));
  const bytes = await basePortrait;
  if (!options.redEyes && !options.tint) {
    return bytes;
  }
  const dataUrl = await page.evaluate(async ({ source, redEyes, tint }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    if (redEyes) {
      for (const cx of [150, 234]) {
        if (redEyes === 'strong') {
          context.fillStyle = '#e01414';
          context.beginPath();
          context.arc(cx, 170, 9.5, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = '#a00d0d';
          context.beginPath();
          context.arc(cx, 170, 4, 0, Math.PI * 2);
          context.fill();
        }
        else {
          context.fillStyle = '#be786e';
          context.beginPath();
          context.arc(cx, 170, 10.5, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = '#d21a1a';
          context.beginPath();
          context.arc(cx, 170, 6.5, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    if (tint) {
      context.globalAlpha = 0.3;
      context.fillStyle = tint;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalAlpha = 1;
    }
    return canvas.toDataURL('image/png');
  }, { source: bytes.toString('base64'), redEyes: options.redEyes, tint: options.tint });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}