import { appBaseUrl } from '@/utils/base-url';
import { getCurrentLocale, translate } from '@/plugins/i18n.plugin';
import { STANDALONE_LOCALE } from './standalone';

export interface DownloadManifest {
  core: { files: string[]; bytes: number; entry: string };
  tools: Record<string, { files: string[]; bytes: number; packable: boolean; reason?: DownloadReason }>;
  locales?: Record<string, { files: string[]; bytes: number }>;
  /** Build chunks are modules; JavaScript assets imported with `?url` need a runtime data URL. */
  moduleFiles?: string[];
  /** Size of every file, so shared files are counted once. */
  sizes?: Record<string, number>;
}

export type DownloadReason = { type: 'runtimeAsset'; asset: string } | { type: 'missingAsset'; asset: string } | { type: 'serverService' } | { type: 'internet' };

export const MAX_FILE_BYTES = 160 * 1024 * 1024;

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
  excludedReasons: { path: string; reason: string }[];
  fileWarning: boolean;
  fileTooLarge: boolean;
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

/** Base64 module and asset URLs dominate the output; the buffer covers the HTML shell and URL metadata. */
export function estimatePackedSize(sourceBytes: number): number {
  return Math.ceil(sourceBytes * 4 / 3) + 16 * 1024;
}

const isUnusedFont = (file: string) => /\.(?:woff|ttf|otf)$/i.test(file);

/** Estimate one standalone file from the unique source files it includes. */
export function estimateManifestPackedSize(manifest: DownloadManifest, files: Iterable<string>, fallbackSourceBytes: number): number {
  if (!manifest.sizes) {
    return estimatePackedSize(fallbackSourceBytes);
  }
  const uniqueFiles = new Set([...files].filter((file) => !isUnusedFont(file)));
  let sourceBytes = 0;
  for (const file of uniqueFiles) {
    sourceBytes += manifest.sizes[file] ?? 0;
  }
  return estimatePackedSize(sourceBytes);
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
  const standaloneToolsBytes = (paths: string[]) =>
    sizes ? union(paths.flatMap((p) => manifest.tools[p].files).filter((file) => !isUnusedFont(file))) : toolsBytes(paths);
  const coreBytes = sizes ? union(manifest.core.files) : manifest.core.bytes;
  const standaloneCoreBytes = sizes ? union(manifest.core.files.filter((file) => !isUnusedFont(file))) : coreBytes;
  const localeBytes = sizes
    ? union(manifest.locales?.[STANDALONE_LOCALE]?.files ?? [])
    : (manifest.locales?.[STANDALONE_LOCALE]?.bytes ?? 0);
  const reasonText = (path: string) => {
    const reason = manifest.tools[path].reason;
    if (reason?.type === 'runtimeAsset') {
      return translate('virkiDownload.reasons.runtimeAsset', { asset: reason.asset });
    }
    if (reason?.type === 'missingAsset') {
      return translate('virkiDownload.reasons.missingAsset', { asset: reason.asset });
    }
    if (reason?.type === 'internet') {
      return translate('virkiDownload.reasons.internet');
    }
    return translate('virkiDownload.reasons.serverService');
  };
  const excludedReasons = native.filter((path) => !manifest.tools[path].packable).map((path) => ({ path, reason: reasonText(path) }));
  const packedFiles = [
    ...manifest.core.files,
    ...(manifest.locales?.[STANDALONE_LOCALE]?.files ?? []),
    ...packable.flatMap((path) => manifest.tools[path].files),
  ];
  const fallbackFileBytes = standaloneCoreBytes + localeBytes + standaloneToolsBytes(packable);
  const fileBytes = estimateManifestPackedSize(manifest, packedFiles, fallbackFileBytes);
  return {
    native,
    packable,
    excluded: native.length - packable.length,
    excludedReasons,
    fileWarning: fileBytes > 50 * 1024 * 1024,
    fileTooLarge: packable.length === 1 && fileBytes > MAX_FILE_BYTES,
    offlineBytes: coreBytes + toolsBytes(native),
    fileBytes,
  };
}

/** `7,5 MB` in Portuguese, `7.5 MB` in English: the number follows the app's language. */
export function formatSize(bytes: number): string {
  const sizeFormat = new Intl.NumberFormat(getCurrentLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
