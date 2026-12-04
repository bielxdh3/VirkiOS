/** Timestamps (seconds) every `interval` seconds, from `start` (inclusive) to `duration` (exclusive), capped at `maxFrames`. */
export function computeTimestamps({
  duration,
  interval,
  start = 0,
  maxFrames = 200,
}: {
  duration: number;
  interval: number;
  start?: number;
  maxFrames?: number;
}): number[] {
  if (!Number.isFinite(duration) || !Number.isFinite(interval) || duration <= 0 || interval <= 0) {
    return [];
  }
  const timestamps: number[] = [];
  for (let i = 0; timestamps.length < maxFrames; i++) {
    const time = Math.round((Math.max(0, start) + i * interval) * 1000) / 1000;
    if (time >= duration) {
      break;
    }
    timestamps.push(time);
  }
  return timestamps;
}

/** Formats seconds as HH:MM:SS.mmm (fixed width, so file names sort correctly). */
export function formatTimestamp(seconds: number): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const s = Math.floor(totalMs / 1000) % 60;
  const m = Math.floor(totalMs / 60000) % 60;
  const h = Math.floor(totalMs / 3600000);
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
}

/** File-name safe variant of the timestamp, e.g. 00-01-05-250. */
export function timestampToFileName(seconds: number): string {
  return formatTimestamp(seconds).replace(/[:.]/g, '-');
}

export function frameFileName(videoName: string, seconds: number, format: 'png' | 'jpg'): string {
  const base = videoName.replace(/\.[^./\\]+$/, '') || 'video';
  return `${base}_${timestampToFileName(seconds)}.${format}`;
}
