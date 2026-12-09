import Captions from '~icons/tabler/badge-cc';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { toSrt, toVtt } from './subtitles';

export const tool = defineVkTool({
  id: 'auto-subtitles',
  template: 'arquivos',
  category: 'Audio',
  icon: Captions,
  keywords: ['subtitles', 'legendas', 'srt', 'vtt', 'whisper', 'transcribe', 'transcrever', 'speech', 'fala', 'audio', 'video'],
  source: { original: null, license: 'GPL-3.0' },
  accept: {
    mime: ['audio/*', 'video/*'],
    ext: ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.flac', '.mp4', '.m4v', '.webm', '.mov', '.mkv'],
  },
  options: [
    { kind: 'segmented', key: 'format', values: ['srt', 'vtt'], default: 'srt' },
    { kind: 'segmented', key: 'model', values: ['tiny', 'base'], default: 'tiny' },
    { kind: 'select', key: 'language', values: ['auto', 'pt', 'en', 'es', 'fr', 'de', 'it'], default: 'auto' },
  ],
  errors: ['no-speech', 'no-audio', 'model-download'],
  run: async ({ id, file }, opts, ctx) => {
    const { transcribe } = await import('./whisper');
    let segments;
    try {
      segments = await transcribe(file!, {
        model: opts.model as 'tiny' | 'base',
        language: String(opts.language),
        onModelProgress: (f) => ctx.progress(f * 0.5),
      });
    }
    catch (error) {
      const name = (error as Error).name;
      if (name === 'EncodingError' || name === 'NotSupportedError') {
        return { id, status: 'error', error: { code: 'no-audio', details: String(error) } };
      }
      if (/fetch|network|load model|Failed to|could not/i.test(String(error))) {
        return { id, status: 'error', error: { code: 'model-download', details: String(error) } };
      }
      throw error;
    }
    if (segments.length === 0) {
      return { id, status: 'error', error: { code: 'no-speech' } };
    }
    const format = opts.format === 'vtt' ? 'vtt' : 'srt';
    const name = `${file!.name.replace(/\.[^.]+$/, '')}.${format}`;
    const text = format === 'vtt' ? toVtt(segments) : `﻿${toSrt(segments)}`;
    return { id, status: 'ok', blob: new File([text], name, { type: format === 'vtt' ? 'text/vtt' : 'application/x-subrip' }), name };
  },
});
