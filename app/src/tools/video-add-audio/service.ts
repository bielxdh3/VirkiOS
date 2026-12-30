// Copied from OmniTools (https://github.com/iib0011/omni-tools), src/pages/tools/video/add-audio/service.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile, parseTime } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export interface AddAudioOptions {
  mode: 'replace' | 'mix';
  volume: number;
  loop: boolean;
  startTime: string;
  endTime: string;
}

export function timeToSeconds(time: string): number {
  return parseTime(time) ?? 0;
}

function buildAudioFilterChain(options: AddAudioOptions): string {
  const volumeScale = (options.volume / 100).toFixed(2);

  const start = timeToSeconds(options.startTime);
  const end = timeToSeconds(options.endTime);
  const delay = start * 1000;

  const filters = [`volume=${volumeScale}`];

  if (start > 0 || end > 0) {
    if (start > 0 && end > 0) {
      filters.push(`atrim=start=0:end=${end - start}`, `adelay=${delay}|${delay}`);
    }
    else if (start > 0) {
      filters.push(`adelay=${delay}|${delay}`);
    }
    else {
      filters.push(`atrim=start=0:end=${end}`);
    }
  }

  // Without a loop a short track ends early and `-shortest` would cut the video with it: fill the rest with silence.
  if (start > 0 || end > 0 || !options.loop) {
    filters.push('apad');
  }

  return filters.join(',');
}

function buildAudioModeFilter(options: AddAudioOptions): string {
  const chain = buildAudioFilterChain(options);
  return options.mode === 'replace'
    ? `[1:a]${chain}[aout]`
    : `[1:a]${chain}[a1];[0:a][a1]amix=inputs=2:duration=longest[aout]`;
}

export function addAudioToVideo(video: File, audio: File, options: AddAudioOptions, run?: FFmpegOptions): Promise<File> {
  return runFFmpegTask(async ({ ffmpeg, tempFile }) => {
    const inputVideo = tempFile('.mp4');
    const inputAudio = tempFile('.mp3');
    const outputName = tempFile('.mp4');

    await ffmpeg.writeFile(inputVideo, await fetchFile(video));
    await ffmpeg.writeFile(inputAudio, await fetchFile(audio));

    await ffmpeg.exec([
      '-i',
      inputVideo,
      ...(options.loop ? ['-stream_loop', '-1'] : []),
      '-i',
      inputAudio,
      '-c:v',
      'copy',
      '-filter_complex',
      buildAudioModeFilter(options),
      '-map',
      options.mode === 'replace' ? '0:v:0' : '0:v',
      '-map',
      '[aout]',
      // Changed from the original: in "mix" with a start or end time it left -shortest out, and the endless `apad`
      // stream made ffmpeg run forever.
      '-shortest',
      '-y',
      outputName,
    ]);

    return mediaFile(await ffmpeg.readFile(outputName), `${baseName(video)}_with_audio.mp4`, 'video/mp4');
  }, run);
}
