import LettersCase from '~icons/tabler/letters-case';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { SUBTITLE_ENCODINGS, decodeSubtitleText } from '../_media-b/subtitle-decode';
import type { SubtitleEncoding } from '../_media-b/subtitle-decode';
import { SubtitleError, convertSubtitles } from './service';
import type { SubtitleFormat } from './service';

const FORMATS: SubtitleFormat[] = ['srt', 'vtt', 'ass'];
const MIME: Record<SubtitleFormat, string> = { srt: 'application/x-subrip', vtt: 'text/vtt', ass: 'text/x-ssa' };

export const tool = defineVkTool({
  id: 'convert-subtitles',
  template: 'arquivos',
  category: 'Video',
  icon: LettersCase,
  keywords: ['subtitles', 'convert', 'srt', 'vtt', 'ass', 'ssa', 'webvtt', 'legendas', 'converter'],
  // The parser and writer are written here; SnapOtter's route runs ffmpeg for this (see service.ts).
  source: { original: null, license: 'GPL-3.0' },
  accept: { mime: [], ext: ['.srt', '.vtt', '.ass', '.ssa'] },
  errors: ['subtitle-unreadable'],
  options: [
    { kind: 'segmented', key: 'format', values: FORMATS, default: 'srt' },
    { kind: 'select', key: 'encoding', values: [...SUBTITLE_ENCODINGS], default: 'auto' },
  ],
  run: async (input, opts) => {
    const format = FORMATS.find((f) => f === opts.format) ?? 'srt';
    const encoding: SubtitleEncoding = SUBTITLE_ENCODINGS.find((e) => e === opts.encoding) ?? 'auto';
    const file = input.file!;
    try {
      const text = convertSubtitles(decodeSubtitleText(new Uint8Array(await file.arrayBuffer()), encoding), format, file.name);
      const name = `${file.name.replace(/\.[^.]+$/, '')}.${format}`;
      return { id: input.id, status: 'ok', blob: new File([text], name, { type: MIME[format] }), name, bytesBefore: file.size, bytesAfter: text.length };
    }
    catch (error) {
      if (error instanceof SubtitleError) {
        return { id: input.id, status: 'error', error: { code: error.code, details: error.message } };
      }
      throw error;
    }
  },
});
