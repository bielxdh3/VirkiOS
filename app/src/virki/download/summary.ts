import { appBaseUrl } from '@/utils/base-url';
import { STANDALONE_LOCALE } from './standalone';

export interface DownloadManifest {
  core: { files: string[]; bytes: number; entry: string };
  tools: Record<string, { files: string[]; bytes: number; packable: boolean; reason?: string }>;
  locales?: Record<string, { files: string[]; bytes: number }>;
}

export interface ToolRef {
  path: string;
  externalUrl?: string;
}

export interface DownloadSummary {
  /** Tools that run inside the portal (no sub-apps). */
  native: string[];
  /** Native tools that can become a file. */
  packable: string[];
  /** Native tools left out of the file option. */
  excluded: number;
  /** Why the file option is unavailable (empty when it is available). */
  fileReason?: string;
  offlineBytes: number;
  fileBytes: number;
}

let manifestPromise: Promise<DownloadManifest> | undefined;

/** Loaded the first time a dialog opens, then kept in memory. A failure is not cached. */
export function loadDownloadManifest(): Promise<DownloadManifest> {
  manifestPromise ??= (async () => {
    const res = await fetch(new URL('virki-download.json', new URL(appBaseUrl, location.origin)).href);
    if (!res.ok) {
      throw new Error(`Could not load the download manifest (${res.status})`);
    }
    return (await res.json()) as DownloadManifest;
  })().catch((error) => {
    manifestPromise = undefined;
    throw error;
  });
  return manifestPromise;
}

export function resetDownloadManifest() {
  manifestPromise = undefined;
}

export function summarize(manifest: DownloadManifest, tools: ToolRef[]): DownloadSummary {
  const native = tools.filter((t) => !t.externalUrl && manifest.tools[t.path]).map((t) => t.path);
  const packable = native.filter((p) => manifest.tools[p].packable);
  // Tool sizes are summed as they are in the manifest: a chunk shared by several tools is counted for each,
  // so the figure is an upper bound (the zip stores shared chunks once).
  const sum = (paths: string[]) => paths.reduce((total, p) => total + manifest.tools[p].bytes, 0);
  const fileReason = packable.length
    ? undefined
    : native.length === 1
      ? manifest.tools[native[0]].reason
      : 'Nenhuma destas ferramentas pode virar um arquivo.';
  return {
    native,
    packable,
    excluded: native.length - packable.length,
    fileReason,
    offlineBytes: manifest.core.bytes + sum(native),
    fileBytes: manifest.core.bytes + (manifest.locales?.[STANDALONE_LOCALE]?.bytes ?? 0) + sum(packable),
  };
}

const sizeFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** `7,5 MB`, `320,0 KB`. */
export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${sizeFormat.format(bytes / 1024 / 1024)} MB` : `${sizeFormat.format(bytes / 1024)} KB`;
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
