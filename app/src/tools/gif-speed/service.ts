import { MediaUnreadableError } from '@/virki/kit/ffmpeg';
import { MediaOptionError, mediaFile } from '../_omni-utils/video-run';

function malformedGif(): never {
  throw new MediaUnreadableError('The GIF data is malformed.');
}

function skipSubBlocks(data: Uint8Array, offset: number): number {
  while (offset < data.length) {
    const size = data[offset] ?? 0;
    offset += 1;
    if (size === 0) {
      return offset;
    }
    if (offset + size > data.length) {
      malformedGif();
    }
    offset += size;
  }
  return malformedGif();
}

/** Scale each Graphics Control Extension delay without decoding or recompressing the GIF frames. */
export function scaleGifFrameDelays(input: Uint8Array, speed: number): Uint8Array {
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new RangeError('GIF speed must be a finite number greater than zero.');
  }

  const data = new Uint8Array(input);
  if (data.length < 14) {
    malformedGif();
  }
  const header = String.fromCharCode(...data.subarray(0, 6));
  if (header !== 'GIF87a' && header !== 'GIF89a') {
    malformedGif();
  }

  const screenPacked = data[10] ?? 0;
  let offset = 13;
  if (screenPacked & 0x80) {
    offset += 3 * (1 << ((screenPacked & 0x07) + 1));
  }
  if (offset > data.length) {
    malformedGif();
  }

  let imageCount = 0;
  let hasTrailer = false;
  while (offset < data.length) {
    const marker = data[offset++] ?? 0;
    if (marker === 0x3b) {
      hasTrailer = true;
      break;
    }

    if (marker === 0x21) {
      if (offset >= data.length) {
        malformedGif();
      }
      const extension = data[offset++] ?? 0;
      if (extension === 0xf9) {
        if (offset >= data.length || data[offset] !== 4 || offset + 5 >= data.length) {
          malformedGif();
        }
        offset += 1;
        const delayOffset = offset + 1;
        const delay = (data[delayOffset] ?? 0) | ((data[delayOffset + 1] ?? 0) << 8);
        const sourceDelay = delay <= 1 ? 10 : delay;
        const scaledDelay = Math.min(0xffff, Math.round(sourceDelay / speed));
        if (scaledDelay < 2) {
          throw new MediaOptionError('speed-limit', 'The requested GIF frame delay is below 20 ms.');
        }
        data[delayOffset] = scaledDelay & 0xff;
        data[delayOffset + 1] = scaledDelay >> 8;
        offset += 4;
        if (data[offset] !== 0) {
          malformedGif();
        }
        offset += 1;
      }
      else {
        offset = skipSubBlocks(data, offset);
      }
      continue;
    }

    if (marker === 0x2c) {
      if (offset + 9 > data.length) {
        malformedGif();
      }
      const imagePacked = data[offset + 8] ?? 0;
      offset += 9;
      if (imagePacked & 0x80) {
        offset += 3 * (1 << ((imagePacked & 0x07) + 1));
      }
      if (offset >= data.length) {
        malformedGif();
      }
      offset += 1;
      offset = skipSubBlocks(data, offset);
      imageCount += 1;
      continue;
    }

    malformedGif();
  }

  if (!hasTrailer || imageCount === 0) {
    malformedGif();
  }
  return data;
}

export async function changeGifSpeed(input: File, { speed }: { speed: number }): Promise<File> {
  const bytes = scaleGifFrameDelays(new Uint8Array(await input.arrayBuffer()), speed);
  const name = input.name.replace(/\.gif$/i, `-${speed}x.gif`);
  return mediaFile(bytes, name, 'image/gif');
}
