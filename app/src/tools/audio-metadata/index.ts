import Tags from '~icons/tabler/tags';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { AUDIO_ACCEPT } from '../_omni-utils/audio';
import { MEDIA_B_ERRORS, runB, snapotter } from '../_media-b/media';
import { editAudioMetadata } from './service';

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export const tool = defineVkTool({
  id: 'audio-metadata',
  template: 'arquivos',
  category: 'Audio',
  icon: Tags,
  keywords: ['audio', 'metadata', 'tags', 'id3', 'title', 'artist', 'album', 'cover', 'capa', 'artista', 'título'],
  source: snapotter('audio-metadata'),
  accept: AUDIO_ACCEPT,
  preview: 'audio',
  engine: 'ffmpeg',
  errors: [...MEDIA_B_ERRORS, 'no-audio', 'cover-unsupported'],
  options: [
    { kind: 'text', key: 'title', default: '' },
    { kind: 'text', key: 'artist', default: '' },
    { kind: 'text', key: 'album', default: '' },
    { kind: 'text', key: 'year', default: '' },
    { kind: 'secondFile', key: 'cover', accept: 'image/*' },
    { kind: 'checkbox', key: 'strip', default: false },
  ],
  run: (input, opts, ctx) => runB(input.id, () => editAudioMetadata(input.file!, {
    strip: Boolean(opts.strip),
    title: text(opts.title),
    artist: text(opts.artist),
    album: text(opts.album),
    year: text(opts.year),
    cover: opts.cover instanceof File ? opts.cover : undefined,
  }, ctx)),
});
