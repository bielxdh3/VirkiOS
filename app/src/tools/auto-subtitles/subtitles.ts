// Subtitle files from speech segments: SubRip (.srt) and WebVTT (.vtt).

export interface Segment {
  /** Seconds. */
  start: number;
  end: number;
  text: string;
}

/** What Whisper (transformers.js) returns for each chunk: the end can be missing on the last one. */
export interface WhisperChunk {
  text: string;
  timestamp: [number | null, number | null];
}

/**
 * Cleans the chunks: trims the text, drops empty ones, closes a missing end (at the audio length, else a few seconds
 * after the start) and makes sure every segment lasts a little and none starts before the previous one ends.
 */
export function normalizeSegments(chunks: WhisperChunk[], duration?: number): Segment[] {
  const out: Segment[] = [];
  for (const chunk of chunks) {
    const text = chunk.text.replace(/\s+/g, ' ').trim();
    if (!text) {
      continue;
    }
    const start = Math.max(chunk.timestamp[0] ?? out.at(-1)?.end ?? 0, out.at(-1)?.end ?? 0);
    let end = chunk.timestamp[1] ?? duration ?? start + 3;
    if (end <= start) {
      end = start + 0.5;
    }
    out.push({ start, end, text });
  }
  return out;
}

function clock(seconds: number, separator: ',' | '.'): string {
  const total = Math.max(0, Math.round(seconds * 1000));
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60000) % 60;
  const h = Math.floor(total / 3600000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(h)}:${two(m)}:${two(s)}${separator}${String(ms).padStart(3, '0')}`;
}

export const srtTime = (seconds: number) => clock(seconds, ',');
export const vttTime = (seconds: number) => clock(seconds, '.');

export function toSrt(segments: Segment[]): string {
  return segments.map((s, i) => `${i + 1}\r\n${srtTime(s.start)} --> ${srtTime(s.end)}\r\n${s.text}\r\n`).join('\r\n');
}

/** WebVTT cue text may not contain "-->" or an ampersand/angle bracket that looks like markup. */
const vttText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toVtt(segments: Segment[]): string {
  const cues = segments.map((s) => `${vttTime(s.start)} --> ${vttTime(s.end)}\n${vttText(s.text)}\n`);
  return `WEBVTT\n\n${cues.join('\n')}`;
}
