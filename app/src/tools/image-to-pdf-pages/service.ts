// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/image/generic/split/service.ts and types.ts

import type { PageSizes } from 'pdf-lib';

export type units = 'pt' | 'mm' | 'in';

export interface InitialValuesType {
  pageFormat: keyof typeof PageSizes;
  pxPerSquareQuantity: number;
  squareQuantity: number;
  unitsPerOneSquare: number;
  unitKind: units;
  padding: number;
}

export class BadImageError extends Error {}
/** The numbers leave no piece of the image to put on a page. */
export class BadScaleError extends Error {}
export class TooManyPagesError extends Error {}

// The pieces are all drawn in one go, so a huge count freezes the tab before Cancel can act.
const MAX_PAGES = 500;

async function splitImage(initImg: HTMLImageElement, widthOfEachPart: number, heightOfEachPart: number): Promise<Blob[]> {
  const { width, height } = initImg;
  const horParts = Math.ceil(width / widthOfEachPart);
  const verParts = Math.ceil(height / heightOfEachPart);
  if (horParts * verParts > MAX_PAGES) {
    throw new TooManyPagesError(`${horParts * verParts} pages`);
  }

  const promises: Promise<Blob>[] = [];

  for (let y = 0; y < verParts; y++) {
    for (let x = 0; x < horParts; x++) {
      const tileW = Math.min(widthOfEachPart, width - x * widthOfEachPart);
      const tileH = Math.min(heightOfEachPart, height - y * heightOfEachPart);

      const canvas = document.createElement('canvas');
      // Keep edge tiles page-sized so PDF placement preserves their scale.
      canvas.width = widthOfEachPart;
      canvas.height = heightOfEachPart;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas not supported');
      }

      ctx.drawImage(initImg, x * widthOfEachPart, y * heightOfEachPart, tileW, tileH, 0, 0, tileW, tileH);

      promises.push(canvasToPng(canvas));
    }
  }

  return Promise.all(promises);
}

export async function splitImagesToPDF(
  input: File,
  values: InitialValuesType,
  { signal, progress }: { signal?: AbortSignal; progress?: (fraction: number) => void } = {},
): Promise<File> {
  const { PDFDocument, PageSizes } = await import('pdf-lib');
  const initImg = await loadImage(input);

  const [pageWidth, pageHeight] = PageSizes[values.pageFormat];
  const ptPerOneSquare = toPts(values.unitsPerOneSquare, values.unitKind);
  const pxPerPt = values.pxPerSquareQuantity / (ptPerOneSquare * values.squareQuantity);
  const paddingInPts = toPts(values.padding, values.unitKind);
  const pageWidthWithPadding = pageWidth - 2 * paddingInPts;
  const pageHeightWithPadding = pageHeight - 2 * paddingInPts;

  const partWidth = Math.round(pageWidthWithPadding * pxPerPt);
  const partHeight = Math.round(pageHeightWithPadding * pxPerPt);
  if (![partWidth, partHeight].every((side) => Number.isFinite(side) && side >= 1)) {
    throw new BadScaleError(`Page piece of ${partWidth} x ${partHeight} pixels`);
  }

  const imgParts = await splitImage(initImg, partWidth, partHeight);

  const pdfDoc = await PDFDocument.create();

  for (const [index, part] of imgParts.entries()) {
    signal?.throwIfAborted();
    const img = await pdfDoc.embedPng(await part.arrayBuffer());
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawImage(img, {
      x: paddingInPts,
      y: paddingInPts,
      width: pageWidthWithPadding,
      height: pageHeightWithPadding,
    });
    progress?.((index + 1) / imgParts.length);
  }

  const pdfBytes = await pdfDoc.save();

  return new File([pdfBytes as BlobPart], input.name.replace(/(\.[^.]*)?$/, `-${Date.now()}.pdf`), {
    type: 'application/pdf',
  });
}

export function loadImage(input: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(input);
    img.src = url;
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new BadImageError('The image could not be opened'));
    };
  });
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Failed to create blob'))), 'image/png');
  });
}

export function toPts(number: number, unit: units): number {
  switch (unit) {
    case 'pt':
      return number;
    case 'mm':
      return (number * 72) / 25.4;
    case 'in':
      return number * 72;
  }
}

export function fromPts(number: number, unit: units): number {
  switch (unit) {
    case 'pt':
      return number;
    case 'mm':
      return (number * 25.4) / 72;
    case 'in':
      return number / 72;
  }
}
