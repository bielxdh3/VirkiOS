// What the picture tools of the Visual template (Leva 2, Task 11) share.
// `areColorsSimilar` is copied from OmniTools (https://github.com/iib0011/omni-tools), src/utils/color.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { colord, extend } from 'colord';
import namesPlugin from 'colord/plugins/names';

export { areColorsSimilar, parseColor, loadImage, canvasToFile };
export type { Rgba };

extend([namesPlugin]);

/** Red, green, blue and alpha, each from 0 to 255. */
type Rgba = [number, number, number, number];

function areColorsSimilar(color1: [number, number, number, number?], color2: [number, number, number, number?], similarity: number): boolean {
  const a1 = color1[3] ?? 255;
  const a2 = color2[3] ?? 255;

  const distance = Math.sqrt(
    (color1[0] - color2[0]) ** 2
    + (color1[1] - color2[1]) ** 2
    + (color1[2] - color2[2]) ** 2
    + (a1 - a2) ** 2,
  );

  const maxDistance = Math.sqrt(255 ** 2 * 4);

  return distance <= (similarity / 100) * maxDistance;
}

/** Any CSS colour: `#rrggbb`, `rgb()`, `hsl()` or a name. */
function parseColor(color: string): Rgba {
  const parsed = colord(color);
  if (!parsed.isValid()) {
    throw new Error(`Invalid color: ${color}`);
  }
  const { r, g, b, a } = parsed.toRgb();
  return [r, g, b, a * 255];
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }
  finally {
    URL.revokeObjectURL(url);
  }
}

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/**
 * The canvas as a file of `type`. A browser cannot encode every type (GIF and BMP come out as PNG), so the name follows
 * what really came out.
 */
async function canvasToFile(canvas: HTMLCanvasElement, original: File, type: string): Promise<File> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => (out ? resolve(out) : reject(new Error('Failed to create the image'))), type);
  });
  const name = blob.type === original.type ? original.name : `${original.name.replace(/\.[^/.]+$/, '')}.${EXTENSIONS[blob.type] ?? 'png'}`;
  return new File([blob], name, { type: blob.type });
}
