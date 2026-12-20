interface WorkerAssetURL {
  url: string;
  release: () => void;
}

/** Module workers can import Blob URLs; large embedded data URLs are unreliable there, especially for WASM. */
export function workerAssetURL(source: string): WorkerAssetURL {
  if (!source.startsWith('data:')) {
    return { url: source, release: () => {} };
  }

  const comma = source.indexOf(',');
  if (comma < 0) {
    return { url: source, release: () => {} };
  }

  const metadata = source.slice(5, comma);
  const payload = source.slice(comma + 1);
  const mimeType = metadata.split(';')[0] || 'text/plain;charset=US-ASCII';
  let blob: Blob;
  if (metadata.split(';').includes('base64')) {
    const chunks: ArrayBuffer[] = [];
    const chunkSize = 1_048_576; // Keep atob's temporary binary strings bounded for large WASM assets.
    for (let offset = 0; offset < payload.length; offset += chunkSize) {
      const binary = atob(payload.slice(offset, offset + chunkSize));
      const bytes = new ArrayBuffer(binary.length);
      const view = new Uint8Array(bytes);
      for (let index = 0; index < binary.length; index += 1) {
        view[index] = binary.charCodeAt(index);
      }
      chunks.push(bytes);
    }
    blob = new Blob(chunks, { type: mimeType });
  }
  else {
    blob = new Blob([decodeURIComponent(payload)], { type: mimeType });
  }

  const url = URL.createObjectURL(blob);
  return { url, release: () => URL.revokeObjectURL(url) };
}
