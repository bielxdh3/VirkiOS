export { checkFile };
export type { FileAccept, FileLimits, FileCheck };

interface FileAccept {
  mime: string[];
  ext: string[];
  /** Signatures that must open the file (any one is enough), compared with its first bytes. */
  magic?: Uint8Array[];
}

interface FileLimits {
  maxBytes?: number;
}

type FileCheck = 'ok' | 'tipo' | 'grande';

const videoMimeByExtension: Record<string, string> = {
  '.3g2': 'video/3gpp2',
  '.3gp': 'video/3gpp',
  '.avi': 'video/x-msvideo',
  '.m4v': 'video/x-m4v',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.ogv': 'video/ogg',
  '.webm': 'video/webm',
  '.wmv': 'video/x-ms-wmv',
};

async function readHead(file: Blob, length: number): Promise<Uint8Array> {
  const part = file.slice(0, length);
  if (typeof part.arrayBuffer === 'function') {
    return new Uint8Array(await part.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(part);
  });
}

function mimeMatches(type: string, allowed: string[]) {
  return allowed.some((m) => (m.endsWith('/*') ? type.startsWith(m.slice(0, -1)) : type === m));
}

/**
 * Checks the name, the declared type and (when given) the first bytes, so a PNG renamed to .pdf is refused.
 * Order: size, then type.
 */
async function checkFile(file: File, accept?: FileAccept, limits?: FileLimits): Promise<FileCheck> {
  if (limits?.maxBytes !== undefined && file.size > limits.maxBytes) {
    return 'grande';
  }
  if (!accept) {
    return 'ok';
  }
  const name = file.name.toLowerCase();
  const extOk = accept.ext.length === 0 || accept.ext.some((e) => name.endsWith(e.toLowerCase().startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`));
  if (!extOk) {
    return 'tipo';
  }
  // A declared type that clearly contradicts the list is refused; an empty one uses extension validation where available.
  if (file.type && accept.mime.length > 0 && !mimeMatches(file.type, accept.mime)) {
    return 'tipo';
  }
  if (!file.type && accept.ext.length === 0 && accept.mime.length > 0 && accept.mime.every((mime) => mime.startsWith('video/'))) {
    const extension = name.slice(name.lastIndexOf('.'));
    const inferredMime = videoMimeByExtension[extension];
    if (!inferredMime || !mimeMatches(inferredMime, accept.mime)) {
      return 'tipo';
    }
  }
  if (accept.magic && accept.magic.length > 0) {
    const longest = Math.max(...accept.magic.map((m) => m.length));
    const head = await readHead(file, longest);
    const match = accept.magic.some((m) => head.length >= m.length && m.every((byte, i) => head[i] === byte));
    if (!match) {
      return 'tipo';
    }
  }
  return 'ok';
}
