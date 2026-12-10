// Options follow SnapOtter's sprite sheet tool (apps/api/src/routes/tools/sprite-sheet.ts, AGPL-3.0): pictures packed in
// one image, with their coordinates as CSS or JSON.
import { composite, createPixels, parseHex } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { packSprites, spriteCss, spriteJson, spriteName };
export type { SpriteSheet, SpriteFrame, SpriteOptions };

interface SpriteOptions {
  /** 0 = pick a square-ish grid. */
  columns: number;
  padding: number;
  background: 'transparent' | 'color';
  color: string;
}
interface SpriteFrame {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}
interface SpriteSheet {
  image: Pixels;
  frames: SpriteFrame[];
}

/** A file name as a CSS-safe name: no extension, lower case, dashes. */
function spriteName(file: string, taken: Set<string> = new Set()): string {
  const base = file.replace(/\.[^/.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sprite';
  let name = base;
  for (let n = 2; taken.has(name); n++) {
    name = `${base}-${n}`;
  }
  taken.add(name);
  return name;
}

/** Packs the pictures in a grid whose cells are as big as the biggest picture; each one sits in the top left of its cell. */
function packSprites(items: { name: string; image: Pixels }[], o: SpriteOptions): SpriteSheet {
  const columns = Math.max(1, Math.min(items.length, o.columns > 0 ? Math.round(o.columns) : Math.ceil(Math.sqrt(items.length))));
  const rows = Math.ceil(items.length / columns);
  const padding = Math.max(0, Math.round(o.padding));
  const cellW = Math.max(...items.map((i) => i.image.width));
  const cellH = Math.max(...items.map((i) => i.image.height));
  const fill = o.background === 'transparent' ? ([0, 0, 0, 0] as const) : parseHex(o.color);
  const image = createPixels(columns * cellW + (columns - 1) * padding, rows * cellH + (rows - 1) * padding, [fill[0], fill[1], fill[2], fill[3]]);
  const frames = items.map((item, n) => {
    const x = (n % columns) * (cellW + padding);
    const y = Math.floor(n / columns) * (cellH + padding);
    composite(image, item.image, x, y);
    return { name: item.name, x, y, width: item.image.width, height: item.image.height };
  });
  return { image, frames };
}

function spriteCss(sheet: SpriteSheet, imageName: string): string {
  const rules = sheet.frames.map((f) => `.sprite-${f.name} {\n  width: ${f.width}px;\n  height: ${f.height}px;\n  background-position: ${f.x ? `-${f.x}px` : '0'} ${f.y ? `-${f.y}px` : '0'};\n}`);
  return [`.sprite {\n  display: inline-block;\n  background-image: url("${imageName}");\n  background-repeat: no-repeat;\n}`, ...rules].join('\n\n');
}

function spriteJson(sheet: SpriteSheet, imageName: string): string {
  return JSON.stringify({
    image: imageName,
    size: { width: sheet.image.width, height: sheet.image.height },
    frames: Object.fromEntries(sheet.frames.map((f) => [f.name, { x: f.x, y: f.y, width: f.width, height: f.height }])),
  }, null, 2);
}
