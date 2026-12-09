// Downloads a big model file once and keeps it in the browser's Cache API, with progress. The files come from the
// Hugging Face Hub like the other models of this portal (the mirror setting `transformers.models-url` is respected).
import { env } from '@huggingface/transformers';

export { fetchModel, modelUrl };

const CACHE = 'virki-models';

function modelUrl(path: string, remoteHost: string = env.remoteHost): string {
  const base = new URL(remoteHost);
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`;
  base.search = '';
  base.hash = '';
  return new URL(path.replace(/^\/+/, ''), base).href;
}

/** The file's bytes. `onProgress` gets 0..1 while downloading; a file already kept is returned at once. */
async function fetchModel(path: string, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<Uint8Array> {
  const url = modelUrl(path);
  const cache = typeof caches === 'undefined' ? undefined : await caches.open(CACHE);
  const kept = await cache?.match(url);
  if (kept) {
    onProgress(1);
    return new Uint8Array(await kept.arrayBuffer());
  }
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) {
    throw new Error(`Model download failed (${response.status})`);
  }
  const total = Number(response.headers.get('content-length')) || 0;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    chunks.push(value);
    received += value.length;
    if (total) {
      onProgress(Math.min(1, received / total));
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  // Keeping it is a bonus: a full disk or a private window must not stop the tool.
  await cache?.put(url, new Response(bytes)).catch(() => {});
  onProgress(1);
  return bytes;
}
