// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/image/generic/create-transparent/index.tsx.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { areColorsSimilar, canvasToFile, loadImage, parseColor } from '../_omni-utils/image-canvas';

export { makeTransparent, createTransparentFile };

/** A copy of `img` where every pixel within `tolerance` percent of `color` is fully transparent. */
function makeTransparent(img: ImageData, color: string, tolerance: number): ImageData {
  const [r, g, b] = parseColor(color);
  const data = new Uint8ClampedArray(img.data);
  for (let i = 0; i < data.length; i += 4) {
    if (areColorsSimilar([data[i], data[i + 1], data[i + 2]], [r, g, b], tolerance)) {
      data[i + 3] = 0;
    }
  }
  return new ImageData(data, img.width, img.height);
}

async function createTransparentFile(file: File, color: string, tolerance: number): Promise<File> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context not supported');
  }
  const image = await loadImage(file);
  canvas.width = image.width;
  canvas.height = image.height;
  ctx.drawImage(image, 0, 0);
  ctx.putImageData(makeTransparent(ctx.getImageData(0, 0, canvas.width, canvas.height), color, tolerance), 0, 0);
  return canvasToFile(canvas, file, 'image/png');
}
