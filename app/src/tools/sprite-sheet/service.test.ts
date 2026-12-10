import { describe, expect, it } from 'vitest';
import { at, solid } from '../_image-kit/test-helpers';
import { packSprites, spriteCss, spriteJson, spriteName } from './service';
import type { SpriteOptions } from './service';

const base: SpriteOptions = { columns: 0, padding: 0, background: 'transparent', color: '#ffffff' };
const items = () => [
  { name: 'a', image: solid(10, 10, [255, 0, 0, 255]) },
  { name: 'b', image: solid(8, 12, [0, 255, 0, 255]) },
  { name: 'c', image: solid(10, 10, [0, 0, 255, 255]) },
];

describe('packSprites', () => {
  it('picks a square-ish grid and records where each picture went', () => {
    const { image, frames } = packSprites(items(), base);
    // 3 pictures: 2 columns, 2 rows; cells are 10 x 12.
    expect([image.width, image.height]).toEqual([20, 24]);
    expect(frames).toEqual([
      { name: 'a', x: 0, y: 0, width: 10, height: 10 },
      { name: 'b', x: 10, y: 0, width: 8, height: 12 },
      { name: 'c', x: 0, y: 12, width: 10, height: 10 },
    ]);
    expect(at(image, 3, 3)).toEqual([255, 0, 0, 255]);
    expect(at(image, 12, 3)).toEqual([0, 255, 0, 255]);
    expect(at(image, 3, 15)).toEqual([0, 0, 255, 255]);
    expect(at(image, 18, 3)[3]).toBe(0);
  });

  it('padding goes between the cells, not around', () => {
    const { image, frames } = packSprites(items(), { ...base, columns: 3, padding: 2 });
    expect([image.width, image.height]).toEqual([34, 12]);
    expect(frames[2].x).toBe(24);
  });

  it('a background colour fills the empty space', () => {
    const { image } = packSprites(items(), { ...base, background: 'color' });
    expect(at(image, 18, 3)).toEqual([255, 255, 255, 255]);
  });
});

describe('names and output', () => {
  it('names are safe for CSS and never repeat', () => {
    const taken = new Set<string>();
    expect(spriteName('My Icon (1).PNG', taken)).toBe('my-icon-1');
    expect(spriteName('my-icon-1.jpg', taken)).toBe('my-icon-1-2');
    expect(spriteName('###.png', taken)).toBe('sprite');
  });

  it('css has one rule per picture with the negative offset', () => {
    const css = spriteCss(packSprites(items(), base), 'sprites.png');
    expect(css).toContain('background-image: url("sprites.png")');
    expect(css).toContain('.sprite-a {\n  width: 10px;\n  height: 10px;\n  background-position: 0 0;\n}');
    expect(css).toContain('.sprite-b {\n  width: 8px;\n  height: 12px;\n  background-position: -10px 0;\n}');
    expect(css).toContain('background-position: 0 -12px;');
  });

  it('json lists the frames and the size', () => {
    const json = JSON.parse(spriteJson(packSprites(items(), base), 'sprites.png'));
    expect(json.size).toEqual({ width: 20, height: 24 });
    expect(json.frames.b).toEqual({ x: 10, y: 0, width: 8, height: 12 });
    expect(json.image).toBe('sprites.png');
  });
});
