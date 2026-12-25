import { describe, expect, it } from 'vitest';
import { gifArgs, gifFilter } from './service';
import type { GifEdit } from './service';

const base: GifEdit = { operation: 'resize', width: 320, cropX: 0, cropY: 0, cropWidth: 100, cropHeight: 80, start: 0, end: 0 };

describe('gifFilter', () => {
  it('resize keeps the shape', () => {
    expect(gifFilter(base)).toBe('scale=320:-1:flags=lanczos');
  });

  it('crop takes width, height, x and y', () => {
    expect(gifFilter({ ...base, operation: 'crop', cropX: 10, cropY: 20 })).toBe('crop=100:80:10:20');
  });

  it('trim starts the clock again at zero, with or without an end', () => {
    expect(gifFilter({ ...base, operation: 'trim', start: 1.5 })).toBe('trim=start=1.5,setpts=PTS-STARTPTS');
    expect(gifFilter({ ...base, operation: 'trim', start: 1, end: 3.25 })).toBe('trim=start=1:end=3.25,setpts=PTS-STARTPTS');
    // An end before the start is read as "until the end".
    expect(gifFilter({ ...base, operation: 'trim', start: 4, end: 2 })).toBe('trim=start=4,setpts=PTS-STARTPTS');
  });

  it('reverse', () => {
    expect(gifFilter({ ...base, operation: 'reverse' })).toBe('reverse');
  });

  it('sizes are whole numbers and never below one', () => {
    expect(gifFilter({ ...base, width: 0.2 })).toBe('scale=1:-1:flags=lanczos');
    expect(gifFilter({ ...base, operation: 'crop', cropX: -5, cropWidth: 10.6 })).toBe('crop=11:80:0:0');
  });
});

describe('gifArgs', () => {
  it('adds a palette and writes a GIF', () => {
    expect(gifArgs('a.gif', 'b.gif', { ...base, operation: 'reverse' })).toEqual([
      '-i', 'a.gif', '-filter_complex', '[0:v]reverse,split[a][b];[a]palettegen[p];[b][p]paletteuse', '-f', 'gif', '-fps_mode', 'vfr', '-r', '100', 'b.gif',
    ]);
  });
});
