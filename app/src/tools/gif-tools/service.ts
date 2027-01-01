// Options follow SnapOtter's GIF tools (apps/api/src/routes/tools/gif-tools.ts, AGPL-3.0): resize, reverse and cut an
// animated GIF, plus crop here. The work is done by the ffmpeg engine of this portal, as in the other GIF tools
// (see gif-speed); this file builds the filter and runs it.
import { runFFmpegTask, fetchFile } from '@/virki/kit/ffmpeg';
import { assertWhole, execEveryInput } from '../_omni-utils/video-checks';
import { mediaFile, baseName } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export { gifFilter, gifArgs, editGif, OPERATIONS };
export type { GifOperation, GifEdit };

const OPERATIONS = ['resize', 'crop', 'trim', 'reverse'] as const;
type GifOperation = (typeof OPERATIONS)[number];

interface GifEdit {
  operation: GifOperation;
  /** resize: new width in pixels (the height follows). */
  width: number;
  /** crop: the area, in pixels. */
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  /** trim: seconds; `end` 0 means until the end. */
  start: number;
  end: number;
}

const seconds = (n: number) => String(Math.round(n * 1000) / 1000);

/** The ffmpeg video filter for the edit. */
function gifFilter(e: GifEdit): string {
  switch (e.operation) {
    case 'resize':
      // An even number is not needed for GIF; -1 keeps the shape.
      return `scale=${Math.max(1, Math.round(e.width))}:-1:flags=lanczos`;
    case 'crop':
      return `crop=${Math.max(1, Math.round(e.cropWidth))}:${Math.max(1, Math.round(e.cropHeight))}:${Math.max(0, Math.round(e.cropX))}:${Math.max(0, Math.round(e.cropY))}`;
    case 'trim':
      return `trim=start=${seconds(e.start)}${e.end > e.start ? `:end=${seconds(e.end)}` : ''},setpts=PTS-STARTPTS`;
    case 'reverse':
      return 'reverse';
  }
}

/** Arguments for ffmpeg: the filter, then a fresh palette so the colours stay good. */
function gifArgs(input: string, output: string, e: GifEdit): string[] {
  return ['-i', input, '-filter_complex', `[0:v]${gifFilter(e)},split[a][b];[a]palettegen[p];[b][p]paletteuse`, '-f', 'gif', '-fps_mode', 'vfr', '-r', '100', output];
}

function editGif(input: File, edit: GifEdit, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputName = tempFile('.gif');
    const outputName = tempFile('.gif');
    const data = await fetchFile(input);
    assertWhole(input.name, data);
    await ffmpeg.writeFile(inputName, data);
    await execEveryInput(ffmpeg, gifArgs(inputName, outputName, edit));
    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(input)}-${edit.operation}.gif`, 'image/gif');
  }, run);
}
