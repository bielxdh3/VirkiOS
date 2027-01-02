// What the video and GIF tools (Leva 2, Task 9) share.
// `getFileExtension` is adapted from OmniTools (https://github.com/iib0011/omni-tools), src/utils/file.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { mediaError } from '@/virki/kit/ffmpeg';
import type { JobContext, VkItemResult } from '@/virki/kit/job-runner';

export { MEDIA_ERRORS, VIDEO_ACCEPT, getFileExtension, baseName, mediaFile, runMedia, failure, boundedNumber, parseTime, parseTimeRange };
export type { FFmpegOptions };

/** What a service passes on to `runFFmpegTask`: the template's cancel signal and progress. */
type FFmpegOptions = Partial<JobContext>;

const MEDIA_ERRORS = ['media-engine', 'media-unreadable', 'media-failed'];
const VIDEO_ACCEPT = { mime: ['video/*'], ext: [] };

function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) {
    return '';
  }
  return filename.slice(lastDot + 1).toLowerCase();
}

const baseName = (file: File) => file.name.replace(/\.[^/.]+$/, '');

/** The file ffmpeg wrote (`readFile` data), ready to download. */
function mediaFile(data: unknown, name: string, type: string): File {
  return new File([new Uint8Array(data as Uint8Array)], name, { type });
}

const failure = (id: string, code: string): VkItemResult => ({ id, status: 'error', error: { code } });

export class MediaOptionError extends Error {
  constructor(readonly code: string, message = code) {
    super(message);
  }
}

async function runMedia(id: string, make: () => Promise<File>): Promise<VkItemResult> {
  try {
    const file = await make();
    return { id, status: 'ok', blob: file, name: file.name, bytesAfter: file.size };
  }
  catch (error) {
    if (error instanceof MediaOptionError) {
      return failure(id, error.code);
    }
    return { id, status: 'error', error: mediaError(error) };
  }
}

/** A number field the user may have emptied or overshot: the original's limits, else its default. */
function boundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = value === null || value === '' ? Number.NaN : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Seconds, `mm:ss` or `hh:mm:ss` (a fraction may use a comma), as seconds. */
function parseTime(text: string): number | null {
  const value = text.trim().replace(',', '.');
  if (!/^(?:\d+:){0,2}\d+(?:\.\d+)?$/.test(value)) {
    return null;
  }
  return value.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** The `timeRange` field: "start - end", or "start -" for the rest of the video (`end` is then absent). */
function parseTimeRange(value: unknown): { start: number; end?: number } | null {
  const parts = (typeof value === 'string' ? value : '').split('-');
  if (parts.length !== 2) {
    return null;
  }
  const start = parseTime(parts[0]);
  if (start === null) {
    return null;
  }
  if (!parts[1].trim()) {
    return { start };
  }
  const end = parseTime(parts[1]);
  return end === null || end <= start ? null : { start, end };
}
