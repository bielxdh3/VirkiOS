// Ported from SnapOtter's reverse-video route (AGPL-3.0). SnapOtter caps the length by server setting; here the cap
// follows from the memory the browser gives the engine (the `reverse` filter holds every decoded frame).
import { InputError, runVideoFilter, videoFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export const MAX_REVERSE_BYTES = 500 * 1024 * 1024;

/** Memory the decoded frames of the clip take (YUV 4:2:0 is 1.5 bytes per pixel). */
export const reversedFrameBytes = (width: number, height: number, fps: number, durationS: number) => width * height * 1.5 * fps * durationS;

export function reverseVideo(input: File, run?: FFmpegOptions): Promise<File> {
  return runVideoFilter(input, run, 'reversed', ({ info }) => {
    const { width, height, fps } = info.video;
    if (info.durationS !== null && reversedFrameBytes(width, height, fps ?? 30, info.durationS) > MAX_REVERSE_BYTES) {
      throw new InputError('too-long', `the clip is too long to reverse (${Math.round(info.durationS)} s at ${width}x${height})`);
    }
    return { filter: videoFilter('reverse'), audioFilter: info.audio ? 'areverse' : undefined, noAudio: !info.audio };
  });
}
