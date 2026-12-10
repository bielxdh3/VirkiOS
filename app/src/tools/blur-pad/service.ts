// Ported from SnapOtter's blur-pad route (AGPL-3.0).
import { runVideoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';
import { TARGETS, canvasFor } from '../aspect-pad/service';
import type { TargetKey } from '../aspect-pad/service';

/** The video itself, sharp and centred, over a copy of it that fills the canvas and is blurred. */
export const blurPadGraph = (cw: number, ch: number, sigma: number) =>
  `[0:v]split[bg][fg];[bg]scale=${cw}:${ch}:force_original_aspect_ratio=increase,crop=${cw}:${ch},gblur=sigma=${sigma}[b];[b][fg]overlay=(W-w)/2:(H-h)/2[v]`;

export function blurPad(input: File, options: { target: TargetKey; blur: number }, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'blurpad', ({ info }) => {
    const [rw, rh] = TARGETS[options.target];
    const { cw, ch } = canvasFor(info.video.width, info.video.height, rw, rh);
    return { complex: blurPadGraph(cw, ch, options.blur) };
  });
}
