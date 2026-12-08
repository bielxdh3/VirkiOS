// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/image/generic/rotate/service.ts
// The SVG path is the original's. Other images are drawn on a canvas instead of going through ffmpeg:
// same size (rotw/roth), same transparent corners, same PNG output, without a 32 MB download.

/** The box around the turned picture. */
export function rotatedSize(width: number, height: number, angle: number): { width: number; height: number } {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  return { width: Math.round(width * cos + height * sin), height: Math.round(width * sin + height * cos) };
}

async function rotateSvg(file: File, angle: number): Promise<File> {
  const svgDoc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
  if (svgDoc.querySelector('parsererror')) {
    throw new Error('Invalid SVG');
  }
  const svgElement = svgDoc.documentElement as unknown as SVGSVGElement;
  let transform = svgElement.getAttribute('transform') || '';
  const whole = Math.trunc(angle);
  if (whole !== 0) {
    // On a parsed document browsers report an empty box, and turn the root <svg> around its own centre.
    const bbox = svgElement.getBBox();
    transform += ` rotate(${whole} ${bbox.x + bbox.width / 2} ${bbox.y + bbox.height / 2})`;
  }
  svgElement.setAttribute('transform', transform.trim());
  return new File([new XMLSerializer().serializeToString(svgDoc)], file.name, { type: 'image/svg+xml' });
}

export async function processImage(file: File, angle: number): Promise<File> {
  if (file.type === 'image/svg+xml') {
    return rotateSvg(file, angle);
  }

  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = rotatedSize(bitmap.width, bitmap.height, angle);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas not supported');
    }
    // Nothing is painted behind the picture, so transparency stays.
    context.translate(width / 2, height / 2);
    context.rotate((angle * Math.PI) / 180);
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      throw new Error('Failed to create blob');
    }
    return new File([blob], `rotated_${file.name.replace(/(\.[^/.]+)?$/, '.png')}`, { type: 'image/png' });
  }
  finally {
    bitmap.close();
  }
}
