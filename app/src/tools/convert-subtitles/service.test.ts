import { describe, expect, it } from 'vitest';
import { SubtitleError, convertSubtitles, formatTime, parseSubtitles } from './service';

const SRT = '﻿1\r\n00:00:01,000 --> 00:00:02,500\r\nHello <i>world</i>\r\nsecond line\r\n\r\n2\r\n00:01:00,250 --> 01:00:00,000\r\nBye\r\n';

describe('parseSubtitles', () => {
  it('reads SRT with a BOM and Windows line breaks', () => {
    expect(parseSubtitles(SRT)).toEqual([
      { start: 1, end: 2.5, text: 'Hello <i>world</i>\nsecond line' },
      { start: 60.25, end: 3600, text: 'Bye' },
    ]);
  });

  it('reads WebVTT: header, notes, short times and cue settings', () => {
    const vtt = 'WEBVTT - title\n\nNOTE a comment\n\nintro\n00:01.000 --> 00:02.000 align:start\nHi\n\n01:00:00.500 --> 01:00:01.000\nLate\n';
    expect(parseSubtitles(vtt)).toEqual([{ start: 1, end: 2, text: 'Hi' }, { start: 3600.5, end: 3601, text: 'Late' }]);
  });

  it('reads ASS: a text with commas, line breaks and style codes', () => {
    const ass = '[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:03.50,0:00:05.00,Default,,0,0,0,,{\\i1}Well, hello{\\i0}\\Nthere\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,First\n';
    expect(parseSubtitles(ass, 'x.ass')).toEqual([{ start: 1, end: 2, text: 'First' }, { start: 3.5, end: 5, text: '<i>Well, hello</i>\nthere' }]);
  });

  it('refuses a file with no subtitle lines', () => {
    expect(() => parseSubtitles('just some text')).toThrow(SubtitleError);
  });
});

describe('convertSubtitles', () => {
  it('turns SRT into WebVTT', () => {
    expect(convertSubtitles(SRT, 'vtt')).toBe('WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello <i>world</i>\nsecond line\n\n00:01:00.250 --> 01:00:00.000\nBye\n');
  });

  it('turns WebVTT into SRT with a counter and commas', () => {
    expect(convertSubtitles('WEBVTT\n\n00:01.000 --> 00:02.000\nHi\n', 'srt')).toBe('1\n00:00:01,000 --> 00:00:02,000\nHi\n');
  });

  it('turns SRT into ASS and back without losing a line', () => {
    const ass = convertSubtitles(SRT, 'ass');
    expect(ass).toContain('Dialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,Hello {\\i1}world{\\i0}\\Nsecond line');
    expect(parseSubtitles(ass, 'x.ass')).toEqual([
      { start: 1, end: 2.5, text: 'Hello <i>world</i>\nsecond line' },
      { start: 60.25, end: 3600, text: 'Bye' },
    ]);
  });

  it('leaves no markup in an ASS line, even when tags are nested or unfinished', () => {
    const ass = convertSubtitles('1\n00:00:01,000 --> 00:00:02,000\n<font color="red">Hi <<script>x</script>there <b>bold</b>\n', 'ass');
    expect(ass).toContain(',,Hi xthere {\\b1}bold{\\b0}');
    expect(ass).not.toMatch(/Dialogue:.*[<>]/);
  });

  it('writes the time of each format', () => {
    expect(formatTime(3661.5, 'srt')).toBe('01:01:01,500');
    expect(formatTime(3661.5, 'vtt')).toBe('01:01:01.500');
    expect(formatTime(3661.5, 'ass')).toBe('1:01:01.50');
    expect(formatTime(59.999, 'ass')).toBe('0:01:00.00');
  });
});

describe('markup in subtitle text (CodeQL: incomplete multi-character sanitization)', () => {
  const dialogue = (text: string) => convertSubtitles('1\n00:00:01,000 --> 00:00:02,000\n' + text + '\n', 'ass').split('\n').find((l) => l.startsWith('Dialogue:'))!;

  it('does not rebuild a tag from the pieces left after removing another', () => {
    expect(dialogue('<scr<script>ipt>alert(1)')).not.toContain('<');
  });

  it('leaves no "<script" behind when the tag never closes', () => {
    const line = dialogue('x <script src=evil');
    expect(line).not.toMatch(/<\s*script/i);
    expect(line).toContain('x script src=evil');
  });

  it('keeps a plain less-than and greater-than sign that is not a tag', () => {
    expect(dialogue('a < b and 3 > 2')).toContain(',,a < b and 3 > 2');
  });
});
