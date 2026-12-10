// Options follow SnapOtter's stitch tool (apps/api/src/routes/tools/stitch.ts, AGPL-3.0): pictures joined side by side or
// top to bottom. (The grid mode of the original is the Collage tool here.)
import { composite, createPixels, parseHex, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { stitch };
export type { StitchOptions };

interface StitchOptions {
  direction: 'horizontal' | 'vertical';
  /** `match`: every picture gets the same height (side by side) or width (top to bottom), the smallest one's, keeping its shape. `original`: sizes are kept. */
  resizeMode: 'match' | 'original';
  alignment: 'start' | 'center' | 'end';
  gap: number;
  background: 'color' | 'transparent';
  color: string;
}

function stitch(images: Pixels[], o: StitchOptions): Pixels {
  const horizontal = o.direction === 'horizontal';
  // The side that is shared: height when side by side, width when stacked.
  const across = (p: Pixels) => (horizontal ? p.height : p.width);
  const along = (p: Pixels) => (horizontal ? p.width : p.height);
  let items = images;
  if (o.resizeMode === 'match') {
    const common = Math.min(...images.map(across));
    items = images.map((p) => {
      if (across(p) === common) {
        return p;
      }
      const scale = common / across(p);
      return resizePixels(p, horizontal ? p.width * scale : common, horizontal ? common : p.height * scale);
    });
  }
  const gap = Math.max(0, Math.round(o.gap));
  const thickness = Math.max(...items.map(across));
  const length = items.reduce((sum, p) => sum + along(p), 0) + gap * (items.length - 1);
  const fill = o.background === 'transparent' ? ([0, 0, 0, 0] as const) : parseHex(o.color);
  const out = createPixels(horizontal ? length : thickness, horizontal ? thickness : length, [fill[0], fill[1], fill[2], fill[3]]);
  let offset = 0;
  for (const p of items) {
    const room = thickness - across(p);
    const side = o.alignment === 'start' ? 0 : o.alignment === 'end' ? room : Math.round(room / 2);
    composite(out, p, horizontal ? offset : side, horizontal ? side : offset);
    offset += along(p) + gap;
  }
  return out;
}
