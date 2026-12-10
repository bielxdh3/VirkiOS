// Subtitle files the tools hand to ffmpeg.
import { fetchFile } from '@/virki/kit/ffmpeg';
import type { FFmpegTaskContext } from '@/virki/kit/ffmpeg';
import { InputError, extOf } from './media';
import { decodeSubtitleText } from './subtitle-decode';

export { SUBTITLE_ACCEPT, stageSubtitle };

const SUBTITLE_ACCEPT = { mime: [], ext: ['.srt', '.vtt', '.ass', '.ssa'] };

/** Writes a subtitle file into the engine as UTF-8 (the subtitle readers of ffmpeg expect it). */
async function stageSubtitle(task: FFmpegTaskContext, file: File): Promise<string> {
  if (!file.size) {
    throw new InputError('subtitle-missing', 'the subtitle file is empty');
  }
  const name = task.tempFile(['.srt', '.vtt', '.ass', '.ssa'].includes(extOf(file.name)) ? extOf(file.name) : '.srt');
  await task.ffmpeg.writeFile(name, decodeSubtitleText(await fetchFile(file)));
  return name;
}
