// Options follow SnapOtter's red eye removal tool (apps/api/src/routes/tools/red-eye-removal.ts, AGPL-3.0). The eyes are
// located by the face detector's two eye points; inside a small circle around each, strongly red pixels lose their red.
// Written for the browser.
import { EYE_LEFT, EYE_RIGHT } from '../_image-ai/face-box';
import type { FaceBox } from '../_image-ai/face-box';
import { clamp, clonePixels } from '../_image-ai/pixels';
import type { Pixels } from '../_image-ai/pixels';

export { removeRedEye };

/**
 * `sensitivity` is 0..100: higher also catches milder reds (and may touch skin tones). A pixel is "red eye" when its red
 * is far above its green and blue; its red is pulled down to their average, darker towards the middle of the pupil.
 */
function removeRedEye(src: Pixels, faces: FaceBox[], sensitivity: number): Pixels {
  const out = clonePixels(src);
  const ratio = 2.4 - (clamp(sensitivity, 0, 100) / 100) * 1.2;
  for (const face of faces) {
    const radius = Math.max(2, face.width * 0.09);
    for (const index of [EYE_RIGHT, EYE_LEFT]) {
      const eye = face.keypoints[index];
      if (!eye) {
        continue;
      }
      const x0 = Math.max(0, Math.floor(eye.x - radius));
      const x1 = Math.min(src.width - 1, Math.ceil(eye.x + radius));
      const y0 = Math.max(0, Math.floor(eye.y - radius));
      const y1 = Math.min(src.height - 1, Math.ceil(eye.y + radius));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const distance = Math.hypot(x + 0.5 - eye.x, y + 0.5 - eye.y) / radius;
          if (distance > 1) {
            continue;
          }
          const i = (y * src.width + x) * 4;
          const r = src.data[i];
          const other = Math.max(src.data[i + 1], src.data[i + 2]);
          if (r < 70 || r / (other + 1) < ratio) {
            continue;
          }
          const fix = (src.data[i + 1] + src.data[i + 2]) / 2;
          // Soft edge: the correction fades out over the outer quarter of the circle.
          const weight = clamp((1 - distance) / 0.25, 0, 1);
          out.data[i] = r * (1 - weight) + fix * 0.85 * weight;
        }
      }
    }
  }
  return out;
}
