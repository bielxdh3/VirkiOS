// Options follow SnapOtter's GIF/WebP converter (apps/api/src/routes/tools/gif-webp.ts, AGPL-3.0): quality, lossless and
// a size percent. GIF to WebP is done by the ffmpeg engine of this portal. ffmpeg cannot read animated WebP, so WebP to
// GIF takes the frames from the browser's own decoder (ImageDecoder) and gives them to ffmpeg to build the GIF.
import { runFFmpegTask, fetchFile, MediaUnreadableError } from '@/virki/kit/ffmpeg';
import { assertWhole, execEveryInput } from '../_omni-utils/video-checks';
import { mediaFile, baseName } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export { gifToWebpArgs, webpToGifArgs, frameRate, isGif, isWebp, convertGifWebp, WebpDecoderMissing };
export type { ConvertOptions };

class WebpDecoderMissing extends Error {}

interface ConvertOptions {
  /** 1..100 */
  quality: number;
  lossless: boolean;
  /** 10..100: size of the result relative to the original. */
  resizePercent: number;
}

const isGif = (b: Uint8Array) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
const isWebp = (b: Uint8Array) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;

function scaleFilter(percent: number): string[] {
  return percent >= 100 ? [] : ['-vf', `scale=trunc(iw*${Math.round(percent) / 100}/2)*2:-2:flags=lanczos`];
}

function gifToWebpArgs(input: string, output: string, o: ConvertOptions): string[] {
  return ['-i', input, ...scaleFilter(o.resizePercent), '-vcodec', 'libwebp', '-lossless', o.lossless ? '1' : '0', '-q:v', String(Math.round(o.quality)), '-loop', '0', '-an', '-f', 'webp', output];
}

/** `pattern` is the numbered frame files, e.g. `f%05d.png`. */
function webpToGifArgs(pattern: string, output: string, fps: number, o: ConvertOptions): string[] {
  const filter = [...(o.resizePercent >= 100 ? [] : [`scale=trunc(iw*${Math.round(o.resizePercent) / 100}):-1:flags=lanczos`]), 'split[a][b];[a]palettegen[p];[b][p]paletteuse'];
  return ['-framerate', String(fps), '-i', pattern, '-filter_complex', `[0:v]${filter.join(',')}`, '-loop', '0', '-f', 'gif', '-fps_mode', 'vfr', '-r', '100', output];
}

/** Frames per second from the frame durations (microseconds): the average, between 1 and 50. */
function frameRate(durations: number[]): number {
  const valid = durations.filter((d) => d > 0);
  if (valid.length === 0) {
    return 10;
  }
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  return Math.min(50, Math.max(1, Math.round((1_000_000 / mean) * 100) / 100));
}

interface DecodedFrames {
  png: Uint8Array[];
  durations: number[];
}

/** Every frame of an animated WebP as a PNG, with its duration. Needs the browser's ImageDecoder. */
async function decodeWebpFrames(data: Uint8Array): Promise<DecodedFrames> {
  const Decoder = (globalThis as unknown as { ImageDecoder?: new (init: { data: Uint8Array; type: string }) => { tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } }; decode: (o: { frameIndex: number }) => Promise<{ image: { displayWidth: number; displayHeight: number; duration: number | null; close: () => void } & CanvasImageSource }> } }).ImageDecoder;
  if (!Decoder) {
    throw new WebpDecoderMissing();
  }
  const decoder = new Decoder({ data, type: 'image/webp' });
  await decoder.tracks.ready;
  const count = decoder.tracks.selectedTrack.frameCount;
  const png: Uint8Array[] = [];
  const durations: number[] = [];
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight);
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    durations.push(image.duration ?? 0);
    image.close();
    png.push(new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()));
  }
  return { png, durations };
}

/** GIF to WebP or WebP to GIF, by what the file is. */
function convertGifWebp(input: File, o: ConvertOptions, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const data = await fetchFile(input);
    if (isGif(data)) {
      assertWhole(input.name, data);
      const inputName = tempFile('.gif');
      const outputName = tempFile('.webp');
      await ffmpeg.writeFile(inputName, data);
      await execEveryInput(ffmpeg, gifToWebpArgs(inputName, outputName, o));
      return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}.webp`, 'image/webp');
    }
    if (!isWebp(data)) {
      throw new MediaUnreadableError(`${input.name}: not a GIF or WebP file`);
    }
    const { png, durations } = await decodeWebpFrames(data);
    const outputName = tempFile('.gif');
    // Frames are written as f00001.png ...; the names stay inside the engine's own memory.
    const prefix = outputName.replace(/\.gif$/, '');
    const frameFiles = png.map((_, i) => `${prefix}-f${String(i + 1).padStart(5, '0')}.png`);
    try {
      for (const [i, frame] of png.entries()) {
        await ffmpeg.writeFile(frameFiles[i], frame);
      }
      await execEveryInput(ffmpeg, webpToGifArgs(`${prefix}-f%05d.png`, outputName, frameRate(durations), o));
      return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}.gif`, 'image/gif');
    }
    finally {
      await Promise.all(frameFiles.map((name) => ffmpeg.deleteFile(name).catch(() => {})));
    }
  }, run);
}
