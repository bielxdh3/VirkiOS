// Ported from SnapOtter's watermark-video route (AGPL-3.0); the image watermark is new. The font is Roboto, which
// Virki already ships, because the ffmpeg.wasm core has no system fonts.
import { fetchFile } from '@/virki/kit/ffmpeg';
import { InputError, evenFilter, extOf, fontFile, hexColor, runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions, POSITIONS } from '../_media-b/media';

export type Position = (typeof POSITIONS)[number];

const MARGIN = 24;

/** `drawtext` places by its own text size (`tw`, `th`), `overlay` by the image's (`w`, `h` with the picture as `W`, `H`). */
export function markPosition(position: Position, kind: 'text' | 'image'): string {
  const [W, H, w, h] = kind === 'text' ? ['w', 'h', 'tw', 'th'] : ['W', 'H', 'w', 'h'];
  const left = `${MARGIN}`;
  const centre = `(${W}-${w})/2`;
  const right = `${W}-${w}-${MARGIN}`;
  const top = `${MARGIN}`;
  const middle = `(${H}-${h})/2`;
  const bottom = `${H}-${h}-${MARGIN}`;
  const [x, y] = {
    tl: [left, top], tc: [centre, top], tr: [right, top],
    l: [left, middle], c: [centre, middle], r: [right, middle],
    bl: [left, bottom], bc: [centre, bottom], br: [right, bottom],
  }[position];
  return kind === 'text' ? `x=${x}:y=${y}` : `${x}:${y}`;
}

export interface WatermarkOptions {
  mode: 'text' | 'image';
  text: string;
  image?: File;
  position: Position;
  fontSize: number;
  /** 0.05 to 1 */
  opacity: number;
  color: string;
  /** Width of the image mark, as a percentage of the video's width. */
  imageWidth: number;
}

/** The text mark: `expansion=none` makes the user's text literal, so `%{...}` is not run as a command. */
export const textFilter = (font: string, textFile: string, o: Pick<WatermarkOptions, 'fontSize' | 'opacity' | 'color' | 'position'>) =>
  `drawtext=fontfile=${font}:textfile=${textFile}:fontsize=${o.fontSize}:fontcolor=${hexColor(o.color, '#ffffff')}@${o.opacity.toFixed(2)}:${markPosition(o.position, 'text')}:expansion=none`;

/**
 * The picture mark: made see-through, scaled to a share of the video's width, then laid over it. In `scale2ref`, `iw` is
 * the width of the reference (the video) and `main_w` the one of the picture being scaled; the last step keeps the size even.
 */
export const imageGraph = (o: Pick<WatermarkOptions, 'opacity' | 'imageWidth' | 'position'>) =>
  `[1:v]format=rgba,colorchannelmixer=aa=${o.opacity.toFixed(2)}[wm0];[wm0][0:v]scale2ref=w=iw*${(o.imageWidth / 100).toFixed(3)}:h=ow/mdar[wm][base];[base][wm]overlay=${markPosition(o.position, 'image')}[marked];[marked]${evenFilter}[v]`;

export function watermarkVideo(input: File, options: WatermarkOptions, run?: FFmpegOptions): Promise<File> {
  if (options.mode === 'text' && !options.text.trim()) {
    return Promise.reject(new InputError('text-missing', 'no watermark text'));
  }
  if (options.mode === 'image' && !options.image) {
    return Promise.reject(new InputError('image-missing', 'no watermark image'));
  }
  return runVideoFilter(input, run, 'watermarked', async ({ task }) => {
    if (options.mode === 'image') {
      const logo = task.tempFile(extOf(options.image!.name) || '.png');
      await task.ffmpeg.writeFile(logo, await fetchFile(options.image!));
      return { complex: imageGraph(options), inputs: [logo] };
    }
    const textFile = task.tempFile('.txt');
    await task.ffmpeg.writeFile(textFile, options.text);
    return { filter: videoFilter(textFilter(await fontFile(task), textFile, options)) };
  });
}
