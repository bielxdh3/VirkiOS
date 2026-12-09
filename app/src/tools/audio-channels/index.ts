import ArrowsLeftRight from '~icons/tabler/arrows-left-right';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { changeChannels } from './service';
import type { ChannelMode } from './service';

const MODES: ChannelMode[] = ['stereo-to-mono', 'mono-to-stereo', 'swap', 'keep-left', 'keep-right'];

export const tool = defineVkTool({
  id: 'audio-channels',
  template: 'arquivos',
  category: 'Audio',
  icon: ArrowsLeftRight,
  keywords: ['audio', 'channels', 'mono', 'stereo', 'swap', 'left', 'right', 'canais', 'esquerdo', 'direito'],
  source: snapotter('audio-channels'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'needs-stereo'],
  options: [{ kind: 'select', key: 'mode', values: MODES, default: 'stereo-to-mono' }],
  run: (input, opts, ctx) => {
    const mode = MODES.find((m) => m === opts.mode) ?? 'stereo-to-mono';
    return runB(input.id, () => changeChannels(input.file!, { mode }, ctx));
  },
});
