// getFileExtension is copied from OmniTools (https://github.com/iib0011/omni-tools), src/utils/file.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import type { FileAccept } from '@/virki/kit/file-check';
import { mediaError } from '@/virki/kit/ffmpeg';
import type { VkItemResult } from '@/virki/kit/job-runner';

export { getFileExtension, audioResult, AUDIO_ACCEPT, MEDIA_ERRORS, InputError };
export type { TaskOptions };

/** What a copied service passes on to `runFFmpegTask`, so cancel and progress work. */
interface TaskOptions {
  signal?: AbortSignal;
  progress?: (fraction: number) => void;
}

// No extension list: OmniTools takes any `audio/*`, and a list here would refuse every other extension.
const AUDIO_ACCEPT: FileAccept = { mime: ['audio/*'], ext: [] };

const MEDIA_ERRORS = ['media-engine', 'media-unreadable', 'media-failed'];

function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0) {
    return '';
  } // No extension
  return filename.slice(lastDot + 1).toLowerCase();
}

/** A mistake in what the user typed. `code` has its own words in the tool's `errors`. */
class InputError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

/** The tool result of one service call. A service that hands back `original` itself had nothing to do. */
async function audioResult(id: string, produce: () => Promise<File>, original?: File): Promise<VkItemResult> {
  try {
    const file = await produce();
    return { id, status: file === original ? 'same' : 'ok', blob: file, name: file.name };
  }
  catch (error) {
    return { id, status: 'error', error: error instanceof InputError ? { code: error.code, details: error.message } : mediaError(error) };
  }
}
