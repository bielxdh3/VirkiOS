// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/image/generic/change-colors/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { areColorsSimilar, canvasToFile, loadImage } from '../_omni-utils/image-canvas';
import type { Rgba } from '../_omni-utils/image-canvas';

export { processImage, replaceColor };

/** Rewrites, in place, every RGBA pixel that is within `similarity` percent of `from`. */
function replaceColor(data: Uint8ClampedArray, from: Rgba, to: Rgba, similarity: number): void {
  for (let i = 0; i < data.length; i += 4) {
    if (areColorsSimilar([data[i], data[i + 1], data[i + 2], data[i + 3]], from, similarity)) {
      data[i] = to[0];
      data[i + 1] = to[1];
      data[i + 2] = to[2];
      data[i + 3] = to[3];
    }
  }
}

async function processImage(file: File, fromColor: Rgba, toColor: Rgba, similarity: number): Promise<File> {
  if (file.type === 'image/svg+xml') {
    const svg = replaceInSvg(await readText(file), fromColor, toColor, similarity);
    return new File([svg], file.name, { type: 'image/svg+xml' });
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas not supported');
  }

  const image = await loadImage(file);
  canvas.width = image.width;
  canvas.height = image.height;
  ctx.drawImage(image, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  replaceColor(imageData.data, fromColor, toColor, similarity);
  ctx.putImageData(imageData, 0, 0);

  // JPG has no transparency: the cleared parts would come out black.
  const type = toColor[3] < 255 && file.type === 'image/jpeg' ? 'image/png' : file.type;
  return canvasToFile(canvas, file, type);
}

function readText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

const rgbToHex = (r: number, g: number, b: number, a = 255): string => `#${[r, g, b, a].map((x) => x.toString(16).padStart(2, '0')).join('')}`;

function hexToRgb(hex: string): Rgba | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [Number.parseInt(result[1], 16), Number.parseInt(result[2], 16), Number.parseInt(result[3], 16), 255] : null;
}

function hexToRgba(hex: string): Rgba | null {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? [Number.parseInt(result[1], 16), Number.parseInt(result[2], 16), Number.parseInt(result[3], 16), Number.parseInt(result[4], 16)] : null;
}

function replaceInSvg(source: string, fromColor: Rgba, toColor: Rgba, similarity: number): string {
  const toColorHex = rgbToHex(...toColor);
  const swap = (match: string, color: Rgba | null) => (color && areColorsSimilar(color, fromColor, similarity) ? toColorHex : match);

  let svg = source.replace(/#[0-9a-f]{3}\b/gi, (match) => swap(match, hexToRgb(`#${match[1]}${match[1]}${match[2]}${match[2]}${match[3]}${match[3]}`)));
  svg = svg.replace(/#[0-9a-f]{6}\b/gi, (match) => swap(match, hexToRgb(match)));
  svg = svg.replace(/#[0-9a-f]{8}\b/gi, (match) => swap(match, hexToRgba(match)));

  svg = svg.replace(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi, (match, r, g, b) =>
    areColorsSimilar([Number(r), Number(g), Number(b), 255], fromColor, similarity) ? `rgb(${toColor[0]}, ${toColor[1]}, ${toColor[2]})` : match);
  svg = svg.replace(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/gi, (match, r, g, b, a) =>
    areColorsSimilar([Number(r), Number(g), Number(b), Math.round(Number.parseFloat(a) * 255)], fromColor, similarity)
      ? `rgba(${toColor[0]}, ${toColor[1]}, ${toColor[2]}, ${toColor[3] / 255})`
      : match);

  const namedColors: Record<string, Rgba> = {
    red: [255, 0, 0, 255],
    green: [0, 128, 0, 255],
    blue: [0, 0, 255, 255],
    black: [0, 0, 0, 255],
    white: [255, 255, 255, 255],
  };
  for (const [name, rgba] of Object.entries(namedColors)) {
    if (areColorsSimilar(rgba, fromColor, similarity)) {
      svg = svg.replace(new RegExp(`\\b${name}\\b`, 'gi'), toColorHex);
    }
  }
  return svg;
}
