// Remove GIF background after SnapOtter (apps/api/src/routes/tools/remove-gif-background.ts, AGPL-3.0): every frame of
// an animated GIF goes through the cut-out model of the Remove background tool and the GIF is built again with see-through
// backgrounds. The GIF is read with gifuct-js (MIT); the new GIF is written by the ffmpeg engine of this portal.
import { parseGIF, decompressFrames } from 'gifuct-js';
import { MediaUnreadableError } from '@/virki/kit/ffmpeg';
import { clonePixels, composite, createPixels } from '../_image-gaps/pixels';
import type { Pixels } from '../_image-gaps/pixels';

export { decodeGif, composeFrames, frameRate, gifArgs, binarizeAlpha, MAX_FRAMES };
export type { RawFrame, GifFrame };

/** More frames than this would take too long with a model run on each one. */
const MAX_FRAMES = 120;

interface RawFrame {
  /** RGBA of the frame's own rectangle. */
  patch: Uint8ClampedArray;
  dims: { left: number; top: number; width: number; height: number };
  /** Milliseconds. */
  delay: number;
  /** 0 or 1: leave; 2: clear the frame's area; 3: go back to what was there before the frame. */
  disposalType: number;
}
interface GifFrame {
  pixels: Pixels;
  delay: number;
}

/** The whole picture at each step, as a viewer would show it (frames only store what changed). */
function composeFrames(width: number, height: number, frames: RawFrame[]): GifFrame[] {
  let canvas = createPixels(width, height);
  let before: Pixels | undefined;
  let previous: RawFrame | undefined;
  const out: GifFrame[] = [];
  for (const frame of frames) {
    if (previous?.disposalType === 2) {
      const { left, top, width: w, height: h } = previous.dims;
      composeClear(canvas, left, top, w, h);
    }
    else if (previous?.disposalType === 3 && before) {
      canvas = clonePixels(before);
    }
    if (frame.disposalType === 3) {
      before = clonePixels(canvas);
    }
    const patch: Pixels = { width: frame.dims.width, height: frame.dims.height, data: frame.patch };
    composite(canvas, patch, frame.dims.left, frame.dims.top);
    out.push({ pixels: clonePixels(canvas), delay: frame.delay });
    previous = frame;
  }
  return out;
}

function composeClear(p: Pixels, left: number, top: number, w: number, h: number) {
  for (let y = Math.max(0, top); y < Math.min(p.height, top + h); y++) {
    for (let x = Math.max(0, left); x < Math.min(p.width, left + w); x++) {
      p.data.fill(0, (y * p.width + x) * 4, (y * p.width + x) * 4 + 4);
    }
  }
}

/** Reads a GIF into full pictures. Throws if the bytes are not a GIF. */
function decodeGif(bytes: Uint8Array): { width: number; height: number; frames: GifFrame[] } {
  if (!(bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46)) {
    throw new MediaUnreadableError('not a GIF file');
  }
  const gif = parseGIF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const raw = decompressFrames(gif, true) as RawFrame[];
  const width = gif.lsd.width;
  const height = gif.lsd.height;
  return { width, height, frames: composeFrames(width, height, raw) };
}

/** Frames per second from the delays: the average, between 1 and 50 (a GIF delay of 0 is shown as 100 ms). */
function frameRate(delays: number[]): number {
  if (delays.length === 0) {
    return 10;
  }
  const mean = delays.reduce((sum, d) => sum + (d > 0 ? d : 100), 0) / delays.length;
  return Math.min(50, Math.max(1, Math.round((1000 / mean) * 100) / 100));
}

/** A GIF has no half see-through: pixels become fully clear or fully solid at `threshold` (0..255). */
function binarizeAlpha(src: Pixels, threshold = 128): Pixels {
  const out = clonePixels(src);
  for (let i = 3; i < out.data.length; i += 4) {
    out.data[i] = out.data[i] >= threshold ? 255 : 0;
  }
  return out;
}

/** `pattern` is the numbered frame files, e.g. `f%05d.png`. A colour is kept for see-through (reserved in the palette). */
function gifArgs(pattern: string, output: string, fps: number): string[] {
  return ['-framerate', String(fps), '-i', pattern, '-filter_complex', '[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=128', '-loop', '0', '-f', 'gif', output];
}
