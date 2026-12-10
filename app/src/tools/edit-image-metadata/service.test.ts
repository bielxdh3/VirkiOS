import piexif from 'piexifjs';
import { describe, expect, it } from 'vitest';
import { BadDateError, editJpegMetadata, NotJpegError, parseExifDate } from './service';
import type { MetadataEdits } from './service';

// A 1x1 JPEG.
const JPEG = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), (c) => c.charCodeAt(0));
const none: MetadataEdits = { author: '', description: '', copyright: '', date: '', clearGps: false };
const read = (bytes: Uint8Array) => piexif.load(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));

describe('editJpegMetadata', () => {
  it('writes author, description, copyright and the dates', () => {
    const out = editJpegMetadata(JPEG, { ...none, author: 'Ana', description: 'A cat', copyright: '(c) Ana', date: '2026-12-09 14:30' });
    const exif = read(out);
    expect(exif['0th'][piexif.ImageIFD.Artist]).toBe('Ana');
    expect(exif['0th'][piexif.ImageIFD.ImageDescription]).toBe('A cat');
    expect(exif['0th'][piexif.ImageIFD.Copyright]).toBe('(c) Ana');
    expect(exif['0th'][piexif.ImageIFD.DateTime]).toBe('2026:12:09 14:30:00');
    expect(exif.Exif[piexif.ExifIFD.DateTimeOriginal]).toBe('2026:12:09 14:30:00');
  });

  it('is still a JPEG, with the picture data after the new EXIF block', () => {
    const out = editJpegMetadata(JPEG, { ...none, author: 'Ana' });
    expect([out[0], out[1]]).toEqual([0xFF, 0xD8]);
    expect(out.length).toBeGreaterThan(JPEG.length);
    expect([out.at(-2), out.at(-1)]).toEqual([JPEG.at(-2), JPEG.at(-1)]);
  });

  it('leaves fields that are empty alone and keeps what was there', () => {
    const first = editJpegMetadata(JPEG, { ...none, author: 'Ana', description: 'old' });
    const second = read(editJpegMetadata(first, { ...none, description: 'new' }));
    expect(second['0th'][piexif.ImageIFD.Artist]).toBe('Ana');
    expect(second['0th'][piexif.ImageIFD.ImageDescription]).toBe('new');
  });

  it('removes the GPS position', () => {
    const withGps = read(JPEG);
    withGps.GPS[1] = 'N';
    const bytes = Uint8Array.from(piexif.insert(piexif.dump(withGps), Array.from(JPEG, (b) => String.fromCharCode(b)).join('')), (c) => c.charCodeAt(0));
    expect(Object.keys(read(bytes).GPS).length).toBeGreaterThan(0);
    expect(Object.keys(read(editJpegMetadata(bytes, { ...none, clearGps: true })).GPS)).toHaveLength(0);
  });

  it('accented text is written as UTF-8', () => {
    const out = read(editJpegMetadata(JPEG, { ...none, author: 'José' }));
    expect(out['0th'][piexif.ImageIFD.Artist]).toBe(unescape(encodeURIComponent('José')));
  });

  it('refuses a file that is not a JPEG and a date it cannot read', () => {
    expect(() => editJpegMetadata(Uint8Array.from([0x89, 0x50, 0x4E, 0x47]), none)).toThrow(NotJpegError);
    expect(() => editJpegMetadata(JPEG, { ...none, date: 'yesterday' })).toThrow(BadDateError);
  });
});

describe('parseExifDate', () => {
  it('accepts a date alone, with minutes or with seconds', () => {
    expect(parseExifDate('2026-01-02')).toBe('2026:01:02 00:00:00');
    expect(parseExifDate('2026-01-02T03:04')).toBe('2026:01:02 03:04:00');
    expect(parseExifDate('2026-01-02 03:04:05')).toBe('2026:01:02 03:04:05');
  });

  it('refuses impossible values', () => {
    expect(() => parseExifDate('2026-13-02')).toThrow(BadDateError);
    expect(() => parseExifDate('2026-01-02 25:00')).toThrow(BadDateError);
  });
});
