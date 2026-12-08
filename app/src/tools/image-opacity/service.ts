// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/image/generic/change-opacity/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { canvasToFile, loadImage, parseColor } from '../_omni-utils/image-canvas';

export { changeOpacity };
export type { OpacityOptions };

interface OpacityOptions {
  opacity: number;
  mode: 'solid' | 'gradient';
  gradientType: 'linear' | 'radial';
  gradientDirection: 'inside-out' | 'outside-in';
  backgroundMode: 'transparent' | 'color';
  backgroundColor: string;
  areaLeft: number;
  areaTop: number;
  /** 0 means the width of the picture. */
  areaWidth: number;
  /** 0 means the height of the picture. */
  areaHeight: number;
}

async function changeOpacity(file: File, options: OpacityOptions): Promise<File> {
  const image = await loadImage(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context not supported');
  }
  canvas.width = image.width;
  canvas.height = image.height;

  if (options.mode === 'solid') {
    applySolidOpacity(ctx, image, options);
  }
  else {
    // The original screen starts the area at the size of the picture; here the fields start at 0.
    applyGradientOpacity(ctx, image, { ...options, areaWidth: options.areaWidth || image.width, areaHeight: options.areaHeight || image.height });
  }

  // JPG has no transparency: a see-through picture would come out darkened.
  const seeThrough = options.mode === 'solid' && options.backgroundMode === 'transparent' && options.opacity < 1;
  return canvasToFile(canvas, file, seeThrough && file.type === 'image/jpeg' ? 'image/png' : file.type);
}

function getGradientRgbTriplet(options: OpacityOptions): string {
  if (options.backgroundMode === 'color' && options.backgroundColor) {
    return parseColor(options.backgroundColor).slice(0, 3).join(',');
  }
  return '255,255,255';
}

function applySolidOpacity(ctx: CanvasRenderingContext2D, image: HTMLImageElement, options: OpacityOptions) {
  ctx.clearRect(0, 0, image.width, image.height);
  if (options.backgroundMode === 'color' && options.backgroundColor) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, image.width, image.height);
  }
  ctx.globalAlpha = options.opacity;
  ctx.drawImage(image, 0, 0);
  ctx.globalAlpha = 1;
}

function applyGradientOpacity(ctx: CanvasRenderingContext2D, image: HTMLImageElement, options: OpacityOptions) {
  const { areaLeft, areaTop, areaWidth, areaHeight } = options;

  ctx.clearRect(0, 0, image.width, image.height);
  ctx.drawImage(image, 0, 0);

  ctx.fillStyle = options.gradientType === 'linear' ? createLinearGradient(ctx, options) : createRadialGradient(ctx, options);
  ctx.fillRect(areaLeft, areaTop, areaWidth, areaHeight);
}

function createLinearGradient(ctx: CanvasRenderingContext2D, options: OpacityOptions) {
  const { areaLeft, areaTop, areaWidth } = options;
  const rgb = getGradientRgbTriplet(options);
  const gradient = ctx.createLinearGradient(areaLeft, areaTop, areaLeft + areaWidth, areaTop);
  gradient.addColorStop(0, `rgba(${rgb},${options.opacity})`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  return gradient;
}

function createRadialGradient(ctx: CanvasRenderingContext2D, options: OpacityOptions) {
  const { areaLeft, areaTop, areaWidth, areaHeight } = options;
  const centerX = areaLeft + areaWidth / 2;
  const centerY = areaTop + areaHeight / 2;
  const radius = Math.min(areaWidth, areaHeight) / 2;
  const rgb = getGradientRgbTriplet(options);

  const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
  const [inner, outer] = options.gradientDirection === 'inside-out' ? [options.opacity, 0] : [0, options.opacity];
  gradient.addColorStop(0, `rgba(${rgb},${inner})`);
  gradient.addColorStop(1, `rgba(${rgb},${outer})`);
  return gradient;
}
