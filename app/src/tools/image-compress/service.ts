// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/image/generic/compress/service.ts
// One image at a time: the Arquivos template runs the list and builds the .zip.

import libUrl from 'browser-image-compression/dist/browser-image-compression.js?url';

export interface InitialValuesType {
  maxFileSizeInMB: number;
  quality: number;
}

export async function compressImage(
  file: File,
  { maxFileSizeInMB, quality }: InitialValuesType,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (percent: number) => void } = {},
): Promise<File> {
  const { default: imageCompression } = await import('browser-image-compression');
  const compressed = await imageCompression(file, {
    maxSizeMB: maxFileSizeInMB,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
    preserveExif: true,
    initialQuality: quality / 100,
    // Without this the library's worker downloads the library from jsDelivr.
    libURL: new URL(libUrl, window.location.href).href,
    signal,
    onProgress: onProgress ?? (() => {}),
  });
  return new File([compressed], file.name, { type: compressed.type });
}
