export { toBase64, dataUri };

/** Base64 of some bytes (browser and node, no `Buffer`). */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const dataUri = (bytes: Uint8Array, mime: string) => `data:${mime};base64,${toBase64(bytes)}`;
