import { describe, expect, it } from 'vitest';
import { computeTimestamps, formatTimestamp, frameFileName, timestampToFileName } from './video-frame-extractor.service';

describe('computeTimestamps', () => {
  it('generates evenly spaced timestamps below the duration', () => {
    expect(computeTimestamps({ duration: 10, interval: 2.5 })).toEqual([0, 2.5, 5, 7.5]);
  });

  it('excludes a timestamp equal to the duration', () => {
    expect(computeTimestamps({ duration: 4, interval: 2 })).toEqual([0, 2]);
  });

  it('honors start and maxFrames', () => {
    expect(computeTimestamps({ duration: 100, interval: 10, start: 5, maxFrames: 3 })).toEqual([5, 15, 25]);
  });

  it('avoids floating point drift', () => {
    expect(computeTimestamps({ duration: 1, interval: 0.1 })).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
  });

  it.each([
    [{ duration: 0, interval: 1 }],
    [{ duration: 10, interval: 0 }],
    [{ duration: 10, interval: -1 }],
    [{ duration: Number.NaN, interval: 1 }],
    [{ duration: Number.POSITIVE_INFINITY, interval: 1 }],
  ])('returns [] for invalid input %j', (params) => {
    expect(computeTimestamps(params)).toEqual([]);
  });
});

describe('formatTimestamp', () => {
  it('formats seconds', () => {
    expect(formatTimestamp(0)).toBe('00:00:00.000');
    expect(formatTimestamp(65.25)).toBe('00:01:05.250');
    expect(formatTimestamp(3661.5)).toBe('01:01:01.500');
  });

  it('clamps negatives', () => {
    expect(formatTimestamp(-3)).toBe('00:00:00.000');
  });
});

describe('file names', () => {
  it('makes file-safe timestamps', () => {
    expect(timestampToFileName(65.25)).toBe('00-01-05-250');
  });

  it('builds frame names without the video extension', () => {
    expect(frameFileName('my.clip.mp4', 1.5, 'png')).toBe('my.clip_00-00-01-500.png');
    expect(frameFileName('', 0, 'jpg')).toBe('video_00-00-00-000.jpg');
  });
});
