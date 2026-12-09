export { SUBTITLE_ENCODINGS, decodeSubtitleText };
export type { SubtitleEncoding };

// WHATWG labels TextDecoder understands. Plenty of SRTs in the wild predate UTF-8. The list is SnapOtter's
// (convert-subtitles route, AGPL-3.0).
const SUBTITLE_ENCODINGS = ['auto', 'utf-8', 'windows-1252', 'windows-1250', 'windows-1251', 'windows-1256', 'iso-8859-2', 'gb18030', 'big5', 'shift_jis', 'euc-kr'] as const;
type SubtitleEncoding = (typeof SUBTITLE_ENCODINGS)[number];

/** "auto" takes valid UTF-8 as it is and otherwise assumes Windows-1252, the usual encoding of old SRT files. */
function decodeSubtitleText(raw: Uint8Array, encoding: SubtitleEncoding = 'auto'): string {
  const text = (() => {
    if (encoding !== 'auto') {
      return new TextDecoder(encoding).decode(raw);
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(raw);
    }
    catch {
      return new TextDecoder('windows-1252').decode(raw);
    }
  })();
  return text.replace(/^\uFEFF/, '');
}
