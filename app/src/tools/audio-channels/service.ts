// Ported from SnapOtter's audio-channels route (AGPL-3.0); "keep left" and "keep right" are new.
import { InputError, runAudioFilter } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export type ChannelMode = 'stereo-to-mono' | 'mono-to-stereo' | 'swap' | 'keep-left' | 'keep-right';

/** The `-af` and `-ac` arguments of each mode. */
export function channelArgs(mode: ChannelMode): { filter?: string; after?: string[] } {
  switch (mode) {
    case 'stereo-to-mono':
      return { after: ['-ac', '1'] };
    case 'mono-to-stereo':
      return { after: ['-ac', '2'] };
    case 'swap':
      return { filter: 'pan=stereo|c0=c1|c1=c0' };
    case 'keep-left':
      return { filter: 'pan=mono|c0=c0' };
    case 'keep-right':
      return { filter: 'pan=mono|c0=c1' };
  }
}

export function changeChannels(input: File, options: { mode: ChannelMode }, run?: FFmpegOptions): Promise<File> {
  return runAudioFilter(input, run, 'channels', ({ info }) => {
    if (options.mode !== 'mono-to-stereo' && info.audio.channels < 2) {
      throw new InputError('needs-stereo', 'this mode needs a stereo file');
    }
    return channelArgs(options.mode);
  });
}
