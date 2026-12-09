// Reading text files the way people really have them: UTF-8 when it is valid UTF-8, else Windows-1252 (the encoding of
// Brazilian Excel "CSV" files and old .txt files), and UTF-16 when a byte order mark says so. `Blob.text()` only knows
// UTF-8, so every other file lost its accents for good.

export { decodeText, hasUtf8Bom, readText };

const hasUtf8Bom = (bytes: Uint8Array): boolean => bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;

/** The text of the bytes, without a byte order mark. */
function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  try {
    // `fatal` makes invalid UTF-8 an error instead of replacement characters; the decoder drops a UTF-8 BOM itself.
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

async function readText(file: Blob): Promise<string> {
  return decodeText(new Uint8Array(await file.arrayBuffer()));
}
