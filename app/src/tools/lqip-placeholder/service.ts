// Options follow SnapOtter's LQIP placeholder tool (apps/api/src/routes/tools/lqip-placeholder.ts, AGPL-3.0): a tiny,
// blurred copy of the picture that can be inlined in a page while the real one loads.
import { gaussianBlur, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { makeLqip, lqipSnippets };

/** The picture shrunk to `width` pixels wide and softened a little. */
function makeLqip(src: Pixels, width: number): Pixels {
  const w = Math.max(2, Math.min(src.width, Math.round(width)));
  const h = Math.max(1, Math.round((src.height * w) / src.width));
  return gaussianBlur(resizePixels(src, w, h), 0.6);
}

/** Ready-to-paste HTML and CSS for the placeholder. `width` and `height` are those of the real picture, so the page does not jump. */
function lqipSnippets(uri: string, width: number, height: number): string {
  return [
    '<!-- HTML -->',
    `<img src="${uri}" width="${width}" height="${height}" alt="" style="filter: blur(12px)">`,
    '',
    '/* CSS */',
    `.placeholder {\n  background-image: url("${uri}");\n  background-size: cover;\n  aspect-ratio: ${width} / ${height};\n  filter: blur(12px);\n}`,
    '',
    `/* data URI */\n${uri}`,
  ].join('\n');
}
