// Ported from SnapOtter's audio-metadata route (AGPL-3.0); the year and the cover picture are new.
import { fetchFile, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import { InputError, audioPlan, extOf, needAudio, probeMedia, readOutput, stageInput } from '../_media-b/media';
import type { FFmpegOptions } from '../_media-b/media';

export interface MetadataOptions {
  strip: boolean;
  title: string;
  artist: string;
  album: string;
  year: string;
  cover?: File;
}

/** Formats that can carry a cover picture next to the sound. */
const COVER_FORMATS = ['.mp3', '.m4a', '.flac'];

/** The tags to write: only the ones filled in. */
export function tagArgs(options: Pick<MetadataOptions, 'title' | 'artist' | 'album' | 'year'>): string[] {
  const tags = { title: options.title, artist: options.artist, album: options.album, date: options.year };
  return Object.entries(tags).flatMap(([key, value]) => (value.trim() ? ['-metadata', `${key}=${value.trim()}`] : []));
}

export function editAudioMetadata(input: File, options: MetadataOptions, run?: FFmpegOptions): Promise<File> {
  const ext = extOf(input.name);
  if (options.cover && !COVER_FORMATS.includes(ext)) {
    return Promise.reject(new InputError('cover-unsupported', `${ext || 'this format'} cannot hold a cover`));
  }
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp3');
    needAudio(await probeMedia(task.ffmpeg, task.tempFile, inName));
    // The same format comes back with the sound untouched: tags only (a format the core cannot write becomes MP3 and is encoded).
    const plan = audioPlan(input.name);
    const same = plan.ext === (ext === '.aac' ? '.m4a' : ext);
    const outName = task.tempFile(same ? ext : plan.ext);

    const args = ['-i', inName];
    if (options.cover) {
      const coverName = task.tempFile(extOf(options.cover.name) || '.jpg');
      await task.ffmpeg.writeFile(coverName, await fetchFile(options.cover));
      args.push('-i', coverName, '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-disposition:v', 'attached_pic', '-metadata:s:v', 'title=Album cover');
    }
    else {
      // A cover that is already in the file stays, unless the tags are being stripped.
      args.push('-map', options.strip ? '0:a' : '0');
    }
    if (options.strip) {
      args.push('-map_metadata', '-1');
    }
    args.push(...tagArgs(options), '-c:a', ...(same ? ['copy'] : plan.args.slice(1)));
    if (ext === '.mp3' || plan.ext === '.mp3') {
      args.push('-id3v2_version', '3');
    }
    args.push(outName);
    await task.ffmpeg.exec(args);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_tags${same ? ext : plan.ext}`, same ? input.type || plan.mime : plan.mime);
  }, run);
}
