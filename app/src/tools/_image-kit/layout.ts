// Where to put a smaller picture on a bigger one.
export { anchor, POSITIONS };
export type { Position };

const POSITIONS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
type Position = (typeof POSITIONS)[number] | 'custom';

/**
 * Top-left corner for a `w` x `h` layer on a `W` x `H` picture. `margin` keeps it off the edge; `custom` puts the layer's
 * centre at (`x`, `y`) percent of the picture. The layer is kept inside the picture whenever it fits.
 */
function anchor(W: number, H: number, w: number, h: number, position: Position, margin = 0, x = 50, y = 50): { x: number; y: number } {
  const keep = (v: number, size: number, total: number) => Math.round(Math.max(0, Math.min(total - size, v)));
  if (position === 'custom') {
    return { x: keep((x / 100) * W - w / 2, w, W), y: keep((y / 100) * H - h / 2, h, H) };
  }
  const col = position.includes('left') ? 0 : position.includes('right') ? 2 : 1;
  const row = position.startsWith('top') ? 0 : position.startsWith('bottom') ? 2 : 1;
  const left = margin;
  const right = W - w - margin;
  const top = margin;
  const bottom = H - h - margin;
  return {
    x: keep(col === 0 ? left : col === 2 ? right : (W - w) / 2, w, W),
    y: keep(row === 0 ? top : row === 2 ? bottom : (H - h) / 2, h, H),
  };
}
