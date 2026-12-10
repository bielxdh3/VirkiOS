// Subtitle conversion in plain JavaScript, so it needs no video engine (SnapOtter runs ffmpeg for it). The accepted
// formats and encodings are SnapOtter's convert-subtitles route (AGPL-3.0); the parsing and writing are written here.
/** A subtitle file with no readable lines. */
export class SubtitleError extends Error {
  readonly code = 'subtitle-unreadable';
}

export { parseSubtitles, writeSubtitles, convertSubtitles, detectFormat, formatTime };
export type { Cue, SubtitleFormat };

type SubtitleFormat = 'srt' | 'vtt' | 'ass';

interface Cue {
  /** Seconds */
  start: number;
  end: number;
  /** Lines joined by `\n`; `<i>`, `<b>` and `<u>` are the only markup kept. */
  text: string;
}

/** What the text of the file says it is (a WebVTT starts with its header, an ASS has an events section). */
function detectFormat(text: string, fileName = ''): SubtitleFormat {
  if (/^\s*WEBVTT/.test(text)) {
    return 'vtt';
  }
  if (/^\s*\[(Script Info|V4\+? Styles|Events)\]/im.test(text)) {
    return 'ass';
  }
  if (/\.vtt$/i.test(fileName)) {
    return 'vtt';
  }
  return /\.(ass|ssa)$/i.test(fileName) && /^Dialogue:/m.test(text) ? 'ass' : 'srt';
}

/** `1:02:03,5`, `01:02:03.500`, `02:03.5` or `1:02:03.50` as seconds. */
function parseTime(value: string): number | null {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const [, h = '0', m, s, fraction = '0'] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(fraction.padEnd(3, '0')) / 1000;
}

const pad = (n: number, width: number) => String(n).padStart(width, '0');

/** `HH:MM:SS` plus the fraction in the style of each format. */
function formatTime(seconds: number, format: SubtitleFormat): string {
  const total = Math.max(0, Math.round(seconds * 1000));
  if (format === 'ass') {
    // ASS counts hundredths: round once, so 59.999 s does not become 0:00:59.100.
    const hundredths = Math.round(total / 10);
    return `${Math.floor(hundredths / 360000)}:${pad(Math.floor(hundredths / 6000) % 60, 2)}:${pad(Math.floor(hundredths / 100) % 60, 2)}.${pad(hundredths % 100, 2)}`;
  }
  const clock = `${pad(Math.floor(total / 3600000), 2)}:${pad(Math.floor(total / 60000) % 60, 2)}:${pad(Math.floor(total / 1000) % 60, 2)}`;
  return `${clock}${format === 'srt' ? ',' : '.'}${pad(total % 1000, 3)}`;
}

function parseBlocks(text: string, header: RegExp | null): Cue[] {
  const cues: Cue[] = [];
  for (const block of (header ? text.replace(header, '') : text).split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0 || /^(NOTE|STYLE|REGION)\b/.test(lines[0])) {
      continue;
    }
    const [from, to] = lines[at].split('-->');
    // WebVTT may put cue settings after the end time (`align:start`).
    const start = parseTime(from);
    const end = parseTime(to.trim().split(/\s+/)[0]);
    const body = lines.slice(at + 1).join('\n').trim();
    if (start !== null && end !== null && body) {
      cues.push({ start, end, text: body });
    }
  }
  return cues;
}

/** ASS override codes (`{\i1}`) become `<i>`; every other one is dropped, and `\N` is a line break. */
function fromAss(text: string): string {
  return text
    .replace(/\{\\([ibu])1\}/g, '<$1>')
    .replace(/\{\\([ibu])0\}/g, '</$1>')
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\[Nn]/g, '\n')
    .replace(/\\h/g, ' ')
    .trim();
}

function parseAss(text: string): Cue[] {
  const cues: Cue[] = [];
  let inEvents = false;
  let columns: string[] = [];
  for (const line of text.split('\n')) {
    const section = /^\[(.+)\]\s*$/.exec(line);
    if (section) {
      inEvents = section[1].toLowerCase() === 'events';
    }
    else if (inEvents && line.startsWith('Format:')) {
      columns = line.slice(7).split(',').map((c) => c.trim().toLowerCase());
    }
    else if (inEvents && line.startsWith('Dialogue:')) {
      const fields = line.slice(9).trimStart().split(',');
      const startAt = columns.indexOf('start');
      const endAt = columns.indexOf('end');
      const textAt = columns.indexOf('text');
      if (startAt < 0 || endAt < 0 || textAt < 0) {
        continue;
      }
      // The text is the last column and may hold commas.
      const body = fromAss(fields.slice(textAt).join(','));
      const start = parseTime(fields[startAt]);
      const end = parseTime(fields[endAt]);
      if (start !== null && end !== null && body) {
        cues.push({ start, end, text: body });
      }
    }
  }
  return cues.sort((a, b) => a.start - b.start);
}

/** The cues of a subtitle file's text, whatever its format. */
function parseSubtitles(raw: string, fileName = ''): Cue[] {
  const text = raw.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const format = detectFormat(text, fileName);
  const cues = format === 'ass' ? parseAss(text) : parseBlocks(text, format === 'vtt' ? /^\s*WEBVTT[^\n]*\n/ : null);
  if (!cues.length) {
    throw new SubtitleError('no subtitle lines found');
  }
  return cues;
}

const ASS_HEADER = `[Script Info]
ScriptType: v4.00+
PlayResX: 384
PlayResY: 288
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,16,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

/** Drops every `<...>` left over (an ASS line has no markup but its override codes). A scan, not a regex, so nothing half-removed stays. */
function stripTags(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    // A "<" starts a tag only when a tag name, "/", "!", "?" or another "<" follows (so "a < b" is plain text).
    if (text[i] === '<' && /[a-z/!?<]/i.test(text[i + 1] ?? '')) {
      const close = text.indexOf('>', i);
      if (close > i) {
        i = close;
      }
      // A tag that never closes loses its "<" and keeps its text, so no "<script" is left in the line.
    }
    else {
      out += text[i];
    }
  }
  return out;
}

function toAss(text: string): string {
  return stripTags(text.replace(/<([ibu])>/gi, '{\\$11}').replace(/<\/([ibu])>/gi, '{\\$10}')).replace(/\n/g, '\\N');
}

function writeSubtitles(cues: Cue[], format: SubtitleFormat): string {
  if (format === 'srt') {
    return `${cues.map((c, i) => `${i + 1}\n${formatTime(c.start, 'srt')} --> ${formatTime(c.end, 'srt')}\n${c.text}\n`).join('\n')}`;
  }
  if (format === 'vtt') {
    return `WEBVTT\n\n${cues.map((c) => `${formatTime(c.start, 'vtt')} --> ${formatTime(c.end, 'vtt')}\n${c.text}\n`).join('\n')}`;
  }
  return ASS_HEADER + cues.map((c) => `Dialogue: 0,${formatTime(c.start, 'ass')},${formatTime(c.end, 'ass')},Default,,0,0,0,,${toAss(c.text)}`).join('\n') + '\n';
}

/** A subtitle file's text in another format. */
function convertSubtitles(raw: string, to: SubtitleFormat, fileName = ''): string {
  return writeSubtitles(parseSubtitles(raw, fileName), to);
}
