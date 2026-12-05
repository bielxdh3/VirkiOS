import { appBaseUrl } from '@/utils/base-url';
import { STANDALONE_LOCALE } from './standalone';

export interface DownloadManifest {
  core: { files: string[]; bytes: number; entry: string };
  tools: Record<string, { files: string[]; bytes: number; packable: boolean; reason?: string }>;
  locales?: Record<string, { files: string[]; bytes: number }>;
  /** Size of every file, so shared files are counted once. */
  sizes?: Record<string, number>;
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
  // Sizes come from the UNION of files: core once, then each file of the selected tools once, however many tools use it.
  const sizes = manifest.sizes;
  const union = (files: string[]) => {
    const unique = new Set(files);
    let total = 0;
    for (const file of unique) {
      total += sizes?.[file] ?? 0;
    }
    return total;
  };
  const toolsBytes = (paths: string[]) =>
    sizes ? union(paths.flatMap((p) => manifest.tools[p].files)) : paths.reduce((total, p) => total + manifest.tools[p].bytes, 0);
  const coreBytes = sizes ? union(manifest.core.files) : manifest.core.bytes;
  const localeBytes = sizes
    ? union(manifest.locales?.[STANDALONE_LOCALE]?.files ?? [])
    : (manifest.locales?.[STANDALONE_LOCALE]?.bytes ?? 0);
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
    offlineBytes: coreBytes + toolsBytes(native),
    fileBytes: coreBytes + localeBytes + toolsBytes(packable),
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
