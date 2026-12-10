import { describe, expect, it } from 'vitest';
import { normalizeSegments, srtTime, toSrt, toVtt, vttTime } from './subtitles';

describe('timestamps', () => {
  it('uses a comma for SRT and a dot for VTT, with hours past 99 minutes', () => {
    expect(srtTime(3661.5)).toBe('01:01:01,500');
    expect(vttTime(3661.5)).toBe('01:01:01.500');
    expect(srtTime(0)).toBe('00:00:00,000');
    expect(vttTime(0)).toBe('00:00:00.000');
    expect(srtTime(0.0004)).toBe('00:00:00,000');
    expect(srtTime(59.9996)).toBe('00:01:00,000');
  });
});

describe('writers', () => {
  const segments = [
    { start: 0, end: 2.5, text: 'Hello & welcome' },
    { start: 2.5, end: 61.25, text: 'Second <line>' },
  ];

  it('writes SRT with numbered cues, blank lines between them and CRLF endings', () => {
    expect(toSrt(segments)).toBe('1\r\n00:00:00,000 --> 00:00:02,500\r\nHello & welcome\r\n\r\n2\r\n00:00:02,500 --> 00:01:01,250\r\nSecond <line>\r\n');
  });

  it('writes WebVTT with the header and escaped cue text', () => {
    expect(toVtt(segments)).toBe('WEBVTT\n\n00:00:00.000 --> 00:00:02.500\nHello &amp; welcome\n\n00:00:02.500 --> 00:01:01.250\nSecond &lt;line&gt;\n');
  });

  it('writes nothing but the header when there is no speech', () => {
    expect(toSrt([])).toBe('');
    expect(toVtt([])).toBe('WEBVTT\n\n');
  });
});

describe('normalizeSegments', () => {
  it('drops empty text, trims, closes a missing end and keeps order', () => {
    const out = normalizeSegments(
      [
        { text: '  Hi   there ', timestamp: [0, 2] },
        { text: '   ', timestamp: [2, 3] },
        { text: 'last', timestamp: [1.5, null] },
      ],
      10,
    );
    expect(out).toEqual([
      { start: 0, end: 2, text: 'Hi there' },
      { start: 2, end: 10, text: 'last' },
    ]);
  });

  it('gives a zero-length segment a little time', () => {
    expect(normalizeSegments([{ text: 'x', timestamp: [4, 4] }])).toEqual([{ start: 4, end: 4.5, text: 'x' }]);
  });
});
