// Edits the EXIF block of a JPEG with piexifjs (https://github.com/hMatoba/piexifjs, MIT). The fields follow SnapOtter's
// metadata editor (apps/api/src/routes/tools/edit-metadata.ts, AGPL-3.0): author, description, copyright, date, and
// removing the GPS position. A field left empty is not touched.
import piexif from 'piexifjs';

export { editJpegMetadata, parseExifDate, NotJpegError, BadDateError };
export type { MetadataEdits };

class NotJpegError extends Error {}
class BadDateError extends Error {}

interface MetadataEdits {
  author: string;
  description: string;
  copyright: string;
  /** `YYYY-MM-DD` or `YYYY-MM-DD HH:MM[:SS]` (also with a T); empty leaves the dates alone. */
  date: string;
  clearGps: boolean;
}

const toBinary = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return s;
};
const fromBinary = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
/** EXIF text is bytes: accented letters are written as UTF-8 so readers show them right. */
const utf8 = (s: string) => unescape(encodeURIComponent(s));

/** `2026-12-09 14:30` as EXIF writes it: `2026:12:09 14:30:00`. Throws BadDateError for anything else. */
function parseExifDate(text: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if (!m) {
    throw new BadDateError(text);
  }
  const [year, month, day, hour = '00', minute = '00', second = '00'] = m.slice(1);
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > 31 || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) {
    throw new BadDateError(text);
  }
  return `${year}:${month}:${day} ${hour}:${minute}:${second}`;
}

function editJpegMetadata(bytes: Uint8Array, edits: MetadataEdits): Uint8Array {
  if (bytes[0] !== 0xFF || bytes[1] !== 0xD8) {
    throw new NotJpegError();
  }
  const date = edits.date.trim() ? parseExifDate(edits.date) : '';
  const jpeg = toBinary(bytes);
  let exif;
  try {
    exif = piexif.load(jpeg);
  }
  catch {
    exif = { '0th': {}, Exif: {}, GPS: {}, Interop: {}, '1st': {}, thumbnail: null };
  }
  if (edits.author.trim()) {
    exif['0th'][piexif.ImageIFD.Artist] = utf8(edits.author.trim());
  }
  if (edits.description.trim()) {
    exif['0th'][piexif.ImageIFD.ImageDescription] = utf8(edits.description.trim());
  }
  if (edits.copyright.trim()) {
    exif['0th'][piexif.ImageIFD.Copyright] = utf8(edits.copyright.trim());
  }
  if (date) {
    exif['0th'][piexif.ImageIFD.DateTime] = date;
    exif.Exif[piexif.ExifIFD.DateTimeOriginal] = date;
    exif.Exif[piexif.ExifIFD.DateTimeDigitized] = date;
  }
  if (edits.clearGps) {
    exif.GPS = {};
  }
  return fromBinary(piexif.insert(piexif.dump(exif), jpeg));
}
