// Options follow SnapOtter's blur faces tool (apps/api/src/routes/tools/blur-faces.ts, AGPL-3.0). The faces are found in
// the browser (see `_image-ai/faces.ts`); this part hides them. Written for the browser.
import type { FaceBox } from '../_image-ai/face-box';
import { clamp, clonePixels, cropPixels, gaussianBlur } from '../_image-ai/pixels';
import type { Pixels } from '../_image-ai/pixels';

export { hideFaces, EFFECTS };
export type { HideOptions, Effect };

const EFFECTS = ['blur', 'pixelate', 'black'] as const;
type Effect = (typeof EFFECTS)[number];

interface HideOptions {
  effect: Effect;
  /** 1..100 */
  strength: number;
  /** Extra room around each face, percent of its size (0..100). */
  padding: number;
}

/** Average colour of every `block` square, in place. */
function pixelateInPlace(p: Pixels, block: number) {
  for (let by = 0; by < p.height; by += block) {
    for (let bx = 0; bx < p.width; bx += block) {
      const x1 = Math.min(bx + block, p.width);
      const y1 = Math.min(by + block, p.height);
      const sum = [0, 0, 0];
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) {
          const i = (y * p.width + x) * 4;
          sum[0] += p.data[i];
          sum[1] += p.data[i + 1];
          sum[2] += p.data[i + 2];
        }
      }
      const n = (x1 - bx) * (y1 - by);
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) {
          p.data.set([sum[0] / n, sum[1] / n, sum[2] / n], (y * p.width + x) * 4);
        }
      }
    }
  }
}

/** Blurs, pixelates or blacks out every face, inside an oval a little bigger than the box. */
function hideFaces(src: Pixels, faces: FaceBox[], o: HideOptions): Pixels {
  const out = clonePixels(src);
  const strength = clamp(o.strength, 1, 100) / 100;
  for (const face of faces) {
    const padX = (face.width * clamp(o.padding, 0, 100)) / 100;
    const padY = (face.height * clamp(o.padding, 0, 100)) / 100;
    const x0 = clamp(Math.floor(face.x - padX), 0, src.width - 1);
    const y0 = clamp(Math.floor(face.y - padY), 0, src.height - 1);
    const x1 = clamp(Math.ceil(face.x + face.width + padX), x0 + 1, src.width);
    const y1 = clamp(Math.ceil(face.y + face.height + padY), y0 + 1, src.height);
    const region = cropPixels(src, x0, y0, x1 - x0, y1 - y0);
    const size = Math.max(region.width, region.height);
    let changed: Pixels;
    if (o.effect === 'blur') {
      changed = gaussianBlur(region, 1 + strength * (size / 4));
    }
    else {
      changed = clonePixels(region);
      if (o.effect === 'pixelate') {
        pixelateInPlace(changed, Math.max(2, Math.round(strength * (size / 5))));
      }
      else {
        for (let i = 0; i < changed.data.length; i += 4) {
          changed.data.set([0, 0, 0], i);
        }
      }
    }
    // Soft oval edge: full inside 80% of the radius, fading to nothing at the edge.
    for (let y = 0; y < region.height; y++) {
      for (let x = 0; x < region.width; x++) {
        const dx = (x + 0.5 - region.width / 2) / (region.width / 2);
        const dy = (y + 0.5 - region.height / 2) / (region.height / 2);
        const d = Math.hypot(dx, dy);
        const cover = clamp((1 - d) / 0.2, 0, 1);
        if (cover > 0) {
          const i = ((y0 + y) * src.width + x0 + x) * 4;
          const j = (y * region.width + x) * 4;
          for (let c = 0; c < 3; c++) {
            out.data[i + c] = src.data[i + c] * (1 - cover) + changed.data[j + c] * cover;
          }
        }
      }
    }
  }
  return out;
}
