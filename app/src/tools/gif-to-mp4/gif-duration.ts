// Total play time of a GIF in seconds, from the delay of each frame.
export function gifDuration(bytes: Uint8Array) {
  const tableSize = (flags: number) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  let at = 13 + tableSize(bytes[10] ?? 0);
  const skipBlocks = () => {
    while (bytes[at]) {
      at += bytes[at]! + 1;
    }
    at++;
  };
  let delay = 0;
  let total = 0;
  while (at < bytes.length) {
    const block = bytes[at++];
    if (block === 0x21) {
      if (bytes[at++] === 0xF9) {
        delay = bytes[at + 2]! | (bytes[at + 3]! << 8);
      }
      skipBlocks();
    }
    else if (block === 0x2C) {
      // Descriptor, local colour table and the LZW code size.
      at += 9 + tableSize(bytes[at + 8]!) + 1;
      skipBlocks();
      // Like FFmpeg, play delays under 2/100 s as 10/100 s.
      total += delay < 2 ? 10 : delay;
      delay = 0;
    }
    else {
      break;
    }
  }
  return total / 100;
}
