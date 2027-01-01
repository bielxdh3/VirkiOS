import * as fflate from 'fflate';
import { Base64 } from 'js-base64';
import { translate as t } from '@/plugins/i18n.plugin';

export type CompressionFormat = 'gzip' | 'zlib' | 'deflate';

const compressors = {
  gzip: fflate.gzipSync,
  zlib: fflate.zlibSync,
  deflate: fflate.deflateSync,
};

export function compressText(text: string, format: CompressionFormat): string {
  return Base64.fromUint8Array(compressors[format](fflate.strToU8(text)));
}

export function decompressText(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }
  if (!Base64.isValid(trimmed)) {
    throw new Error(t('tools.gzip-converter.service.text.invalid-base64-string'));
  }

  let decompressed: Uint8Array;
  try {
    decompressed = fflate.decompressSync(Base64.toUint8Array(trimmed));
  }
  catch {
    throw new Error(t('tools.gzip-converter.service.text.invalid-compressed-data'));
  }
  return fflate.strFromU8(decompressed);
}