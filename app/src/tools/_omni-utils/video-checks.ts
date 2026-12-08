// For the tools where ffmpeg carries on without part of the input: a broken file must be an error, never a download.
import { MediaUnreadableError } from '@/virki/kit/ffmpeg';
import type { FFmpegTaskContext } from '@/virki/kit/ffmpeg';

export { assertWhole, execEveryInput };

/** ffmpeg drops what it cannot read and still exits 0: these log lines are the only sign of it. */
const SKIPPED_INPUT = ['Invalid data found when processing input', 'Output file is empty'];

async function execEveryInput(ffmpeg: FFmpegTaskContext['ffmpeg'], args: string[]): Promise<void> {
  let skipped = '';
  const listen = ({ message }: { message: string }) => {
    if (SKIPPED_INPUT.some((line) => message.includes(line))) {
      skipped ||= message;
    }
  };
  ffmpeg.on('log', listen);
  try {
    await ffmpeg.exec(args);
  }
  finally {
    ffmpeg.off('log', listen);
  }
  if (skipped) {
    throw new MediaUnreadableError(skipped);
  }
}

/** A GIF or JPEG that stops halfway decodes without a word, so their structure is read here. Call before `writeFile`. */
function assertWhole(name: string, data: Uint8Array): void {
  const gif = data[0] === 0x47 && data[1] === 0x49 && data[2] === 0x46;
  const jpeg = data[0] === 0xFF && data[1] === 0xD8;
  if ((gif && !isWholeGif(data)) || (jpeg && !isWholeJpeg(data))) {
    throw new MediaUnreadableError(`${name}: the file stops before its end`);
  }
}

function isWholeGif(data: Uint8Array): boolean {
  const colourTable = (flags: number) => (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0);
  let at = 13 + colourTable(data[10]);
  let pictures = 0;
  while (at < data.length) {
    const block = data[at++];
    if (block === 0x3B) {
      return pictures > 0;
    }
    if (block === 0x2C) {
      // Position and size (9 bytes), the picture's own colours, then the LZW code size.
      at += 10 + colourTable(data[at + 8]);
      pictures++;
    }
    else if (block === 0x21) {
      at++;
    }
    else {
      return false;
    }
    // Both kinds end in sized chunks closed by a zero.
    while (at < data.length && data[at]) {
      at += data[at] + 1;
    }
    if (at++ >= data.length) {
      return false;
    }
  }
  // Some encoders leave the final byte out: ending exactly between two blocks is still a whole file.
  return pictures > 0 && at === data.length;
}

function isWholeJpeg(data: Uint8Array): boolean {
  // Jump over the header segments (a thumbnail in there has its own end marker), then look for the picture's end.
  let at = 2;
  while (at + 3 < data.length && data[at] === 0xFF && data[at + 1] !== 0xDA) {
    at += data[at + 1] === 0xFF ? 1 : 2 + data[at + 2] * 256 + data[at + 3];
  }
  for (; at + 1 < data.length; at++) {
    if (data[at] === 0xFF && data[at + 1] === 0xD9) {
      return true;
    }
  }
  return false;
}
