// What the audio and video tools of the SnapOtter port share: reading a file's streams, choosing the output
// encoders and running one ffmpeg command. The container and encoder choices follow SnapOtter's media-tool.ts
// (https://github.com/snapotter-hq/SnapOtter/blob/8c438c33898148f63118c9318354d0b5dddbc3c2/apps/api/src/lib/media-tool.ts,
// AGPL-3.0), adapted to the encoders the ffmpeg.wasm core really has (no AV1, no rubberband, no VAAPI).
import { MediaUnreadableError, fetchFile, mediaError, runFFmpegTask } from '@/virki/kit/ffmpeg';
import type { FFmpegTaskContext } from '@/virki/kit/ffmpeg';
import type { VkItemResult } from '@/virki/kit/job-runner';
import { InputError } from '../_omni-utils/audio';
import { baseName, mediaFile } from '../_omni-utils/video-run';
import type { FFmpegOptions } from '../_omni-utils/video-run';

export {
  InputError,
  MEDIA_B_ERRORS,
  extOf,
  parseProbe,
  probeMedia,
  audioPlan,
  videoPlan,
  fixedPlan,
  copyPlan,
  evenFilter,
  videoFilter,
  seconds,
  loudnormFilter,
  hexColor,
  runB,
  runAudioFilter,
  runVideoFilter,
  stageInput,
  needAudio,
  needVideo,
  readOutput,
  fontFile,
  openFontDir,
  POSITIONS,
};
export type { MediaInfo, AudioInfo, VideoInfo, AudioPlan, VideoPlan, Job, FFmpegOptions };

const MEDIA_B_ERRORS = ['media-engine', 'media-unreadable', 'media-failed'];

interface AudioInfo {
  codec: string;
  sampleRate: number;
  channels: number;
  /** Bits per sample of the decoded signal (0 for lossy codecs, which have no fixed depth). */
  bits: number;
  bitrate: number | null;
}

interface VideoInfo {
  codec: string;
  width: number;
  height: number;
  fps: number | null;
}

interface MediaInfo {
  durationS: number | null;
  audio?: AudioInfo;
  video?: VideoInfo;
  /** Subtitle tracks inside the file, as ffmpeg numbers them among the subtitle streams. */
  subtitles: { codec: string; language?: string }[];
  tags: Record<string, string>;
}

type Json = Record<string, unknown>;

const num = (value: unknown): number | null => {
  const n = typeof value === 'string' || typeof value === 'number' ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n : null;
};

/** `30000/1001` or `25` as a number. */
function rate(value: unknown): number | null {
  if (typeof value !== 'string') {
    return null;
  }
  const [a, b] = value.split('/').map(Number);
  if (!Number.isFinite(a) || a <= 0) {
    return null;
  }
  return b ? a / b : Number.isFinite(b) ? null : a;
}

/** What `ffprobe -show_format -show_streams -of json` printed, as the few facts the tools use. */
function parseProbe(json: unknown): MediaInfo {
  const root = (json ?? {}) as Json;
  const format = (root.format ?? {}) as Json;
  const streams = Array.isArray(root.streams) ? (root.streams as Json[]) : [];
  const info: MediaInfo = { durationS: num(format.duration), subtitles: [], tags: {} };

  for (const [key, value] of Object.entries((format.tags ?? {}) as Json)) {
    info.tags[key.toLowerCase()] = String(value);
  }
  for (const s of streams) {
    const type = s.codec_type;
    const codec = typeof s.codec_name === 'string' ? s.codec_name : '';
    if (type === 'audio' && !info.audio) {
      info.audio = {
        codec,
        sampleRate: num(s.sample_rate) ?? 44100,
        channels: num(s.channels) ?? 2,
        bits: num(s.bits_per_raw_sample) ?? num(s.bits_per_sample) ?? 0,
        bitrate: num(s.bit_rate),
      };
    }
    // A cover picture in an audio file is a "video" stream too, with one frame and no frame rate.
    else if (type === 'video' && !info.video && (s.disposition as Json | undefined)?.attached_pic !== 1) {
      info.video = { codec, width: num(s.width) ?? 0, height: num(s.height) ?? 0, fps: rate(s.avg_frame_rate) ?? rate(s.r_frame_rate) };
    }
    else if (type === 'subtitle') {
      info.subtitles.push({ codec, language: (s.tags as Json | undefined)?.language as string | undefined });
    }
    if (info.durationS === null) {
      info.durationS = num(s.duration);
    }
  }
  return info;
}

/** Reads the streams with the core's own ffprobe (it only reads headers, so it is fast on big files). */
async function probeMedia(ffmpeg: FFmpegTaskContext['ffmpeg'], tempFile: (ext: string) => string, inputName: string): Promise<MediaInfo> {
  const out = tempFile('.json');
  // The core's ffprobe reports -1 even when it worked, so its exit code means nothing: the answer file does.
  await ffmpeg.ffprobe(['-v', 'error', '-show_format', '-show_streams', '-of', 'json', '-o', out, inputName]);
  let text: string | Uint8Array = '';
  try {
    text = (await ffmpeg.readFile(out, 'utf8')) as string | Uint8Array;
  }
  catch {
    // No answer file: ffprobe could not open the input.
  }
  const json = typeof text === 'string' ? text : new TextDecoder().decode(text);
  if (!json.trim()) {
    throw new MediaUnreadableError('ffprobe could not read the file');
  }
  return parseProbe(JSON.parse(json));
}

/** The extension with its dot, lower case (`''` when the name has none). */
function extOf(name: string): string {
  const match = /\.[^./\\]+$/.exec(name);
  return match ? match[0].toLowerCase() : '';
}

interface AudioPlan {
  ext: string;
  mime: string;
  args: string[];
}

/** Which PCM width keeps what the source had, so a 24-bit FLAC does not come back as 16-bit WAV. */
function pcmCodec(bits: number): string {
  return bits > 24 ? 'pcm_s32le' : bits > 16 ? 'pcm_s24le' : 'pcm_s16le';
}

/**
 * The encoder for a filtered audio file, by the source's extension (the same format comes back). Formats the core can
 * only read (wma, amr, aiff...) come back as MP3.
 */
function audioPlan(fileName: string, audio?: Pick<AudioInfo, 'bits'>): AudioPlan {
  switch (extOf(fileName)) {
    case '.wav':
      return { ext: '.wav', mime: 'audio/wav', args: ['-c:a', pcmCodec(audio?.bits ?? 0)] };
    case '.ogg':
      // Quality-based, not a fixed bitrate: libvorbis refuses a high fixed bitrate on a low sample rate.
      return { ext: '.ogg', mime: 'audio/ogg', args: ['-c:a', 'libvorbis', '-q:a', '6'] };
    case '.opus':
      return { ext: '.opus', mime: 'audio/opus', args: ['-c:a', 'libopus', '-b:a', '128k'] };
    case '.flac':
      return { ext: '.flac', mime: 'audio/flac', args: ['-c:a', 'flac'] };
    case '.m4a':
    case '.aac':
    case '.mp4':
      return { ext: '.m4a', mime: 'audio/mp4', args: ['-c:a', 'aac', '-b:a', '192k'] };
    default:
      return { ext: '.mp3', mime: 'audio/mpeg', args: ['-c:a', 'libmp3lame', '-b:a', '192k'] };
  }
}

interface VideoPlan {
  ext: string;
  mime: string;
  /** Video encoder arguments. */
  video: string[];
  /** Audio encoder arguments (for when the sound is changed). */
  audio: string[];
  /** Muxer arguments. */
  mux: string[];
}

const H264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p'];
const AAC = ['-c:a', 'aac', '-b:a', '192k'];

/**
 * The container and encoders for a re-encoded video: the same container when the core can write it (MP4, MOV, MKV,
 * WebM), MP4 for the others (AVI, FLV, WMV, MPEG, 3GP...). VP9 runs in real-time mode: the default would take hours
 * in the browser.
 */
function videoPlan(fileName: string): VideoPlan {
  switch (extOf(fileName)) {
    case '.webm':
      return { ext: '.webm', mime: 'video/webm', video: ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8'], audio: ['-c:a', 'libopus'], mux: [] };
    case '.mkv':
      return { ext: '.mkv', mime: 'video/x-matroska', video: H264, audio: AAC, mux: [] };
    case '.mov':
      return { ext: '.mov', mime: 'video/quicktime', video: H264, audio: AAC, mux: ['-movflags', '+faststart', '-video_track_timescale', '90000'] };
    default:
      return { ext: '.mp4', mime: 'video/mp4', video: H264, audio: AAC, mux: ['-movflags', '+faststart', '-video_track_timescale', '90000'] };
  }
}

/**
 * The container for a tool that copies the picture without encoding it again: the same one when the core can write it,
 * else MKV, which holds nearly any codec (MP4 would refuse some).
 */
function copyPlan(fileName: string): { ext: string; mime: string; audio: string[] } {
  switch (extOf(fileName)) {
    case '.mp4':
    case '.m4v':
      return { ext: '.mp4', mime: 'video/mp4', audio: AAC };
    case '.mov':
      return { ext: '.mov', mime: 'video/quicktime', audio: AAC };
    case '.webm':
      return { ext: '.webm', mime: 'video/webm', audio: ['-c:a', 'libopus'] };
    default:
      return { ext: '.mkv', mime: 'video/x-matroska', audio: AAC };
  }
}

/** A plan for a fixed output the tool names itself. */
const fixedPlan = (ext: string, mime: string, args: string[]): AudioPlan => ({ ext, mime, args });

/** libx264 and VP9 in 4:2:0 refuse an odd width or height. */
const evenFilter = 'crop=trunc(iw/2)*2:trunc(ih/2)*2';

/** `-vf` value: the given filters, then the even-size guard. */
function videoFilter(...filters: (string | false | undefined)[]): string {
  return [...filters.filter(Boolean), evenFilter].join(',');
}

/** A plain decimal ffmpeg accepts (no exponent, no trailing zeros). */
function seconds(value: number): string {
  const text = value.toFixed(3).replace(/\.?0+$/, '');
  return text === '' || text === '-0' ? '0' : text;
}

/**
 * loudnorm misses its target on sound shorter than 3 s, so a short clip is padded with silence (which the loudness
 * measurement ignores) and cut back to its length afterwards.
 */
function loudnormFilter(targetLufs: number, durationS: number | null): string {
  const loudnorm = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:linear=false`;
  return durationS !== null && durationS < 3 ? `apad=whole_dur=4,${loudnorm},atrim=end=${seconds(durationS)}` : loudnorm;
}

/** `#rrggbb` as ffmpeg writes a colour. */
function hexColor(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return `0x${(/^#[\da-f]{6}$/i.test(text) ? text : fallback).slice(1)}`;
}

/** What a tool's `run` returns: the file, or the plain-words error. */
async function runB(id: string, produce: () => Promise<File>): Promise<VkItemResult> {
  try {
    const file = await produce();
    return { id, status: 'ok', blob: file, name: file.name, bytesAfter: file.size };
  }
  catch (error) {
    return { id, status: 'error', error: error instanceof InputError ? { code: error.code, details: error.message } : mediaError(error) };
  }
}

/** Writes the user's file into the engine; the extension tells nothing to ffmpeg but keeps logs readable. */
async function stageInput(task: FFmpegTaskContext, file: File, fallbackExt: string): Promise<string> {
  const name = task.tempFile(extOf(file.name) || fallbackExt);
  await task.ffmpeg.writeFile(name, await fetchFile(file));
  return name;
}

/** Reads what ffmpeg wrote and refuses an empty file (ffmpeg exits 0 when every input was dropped). */
async function readOutput(task: FFmpegTaskContext, name: string): Promise<Uint8Array> {
  const data = (await task.ffmpeg.readFile(name)) as Uint8Array;
  if (!data.length) {
    throw new MediaUnreadableError('Output file is empty');
  }
  return data;
}

function needAudio(info: MediaInfo): asserts info is MediaInfo & { audio: AudioInfo } {
  if (!info.audio) {
    throw new InputError('no-audio', 'the file has no audio track');
  }
}

function needVideo(info: MediaInfo): asserts info is MediaInfo & { video: VideoInfo } {
  if (!info.video) {
    throw new InputError('no-video', 'the file has no picture');
  }
}

interface Job {
  task: FFmpegTaskContext;
  inName: string;
  info: MediaInfo & { audio: AudioInfo };
  plan: AudioPlan;
  /** A file name for the output, with the plan's extension. */
  outName: string;
}

/**
 * The shape most audio tools have: read the file, run `build` for the arguments between `-i` and the encoder, write
 * `<name>_<suffix>.<ext>`. `build` returns the filter chain and any extra arguments.
 */
async function runAudioFilter(
  input: File,
  run: FFmpegOptions | undefined,
  suffix: string,
  build: (job: Job) => { filter?: string; before?: string[]; after?: string[]; plan?: Partial<AudioPlan> },
): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp3');
    const info = await probeMedia(task.ffmpeg, task.tempFile, inName);
    needAudio(info);
    const base = audioPlan(input.name, info.audio);
    // `outName` is needed by `build` only for its extension, which comes from the plan.
    const job: Job = { task, inName, info, plan: base, outName: '' };
    const made = build(job);
    const plan = { ...base, ...made.plan };
    const outName = task.tempFile(plan.ext);
    await task.ffmpeg.exec([
      ...(made.before ?? []),
      '-i', inName,
      '-vn',
      ...(made.filter ? ['-af', made.filter] : []),
      ...(made.after ?? []),
      ...plan.args,
      outName,
    ]);
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_${suffix}${plan.ext}`, plan.mime);
  }, run);
}

interface Spec {
  filter?: string;
  complex?: string;
  /** Files already in the engine that come after the video as inputs 1, 2... */
  inputs?: string[];
  before?: string[];
  reencodeAudio?: boolean;
  noAudio?: boolean;
  audioFilter?: string;
  /** Runs when the command is over, whether it worked or not. */
  cleanup?: () => Promise<void>;
}

interface VideoJob {
  task: FFmpegTaskContext;
  inName: string;
  info: MediaInfo & { video: VideoInfo };
  plan: VideoPlan;
}

/** The container stays the same (MP4 and M4V are one family), so the sound can be copied as it is. */
const sameContainer = (fileName: string, ext: string) => extOf(fileName) === ext || (extOf(fileName) === '.m4v' && ext === '.mp4');

/**
 * The shape most video tools have: re-encode the picture with a filter chain, keep the sound as it is (`-c:a copy`,
 * unless `reencodeAudio`) and write `<name>_<suffix>.<ext>`.
 */
async function runVideoFilter(
  input: File,
  run: FFmpegOptions | undefined,
  suffix: string,
  build: (job: VideoJob) => Spec | Promise<Spec>,
): Promise<File> {
  return runFFmpegTask(async (task) => {
    const inName = await stageInput(task, input, '.mp4');
    const info = await probeMedia(task.ffmpeg, task.tempFile, inName);
    needVideo(info);
    const plan = videoPlan(input.name);
    const made = await build({ task, inName, info, plan });
    const outName = task.tempFile(plan.ext);
    // WebM cannot hold AAC, and the sound of an AVI or WMV (PCM, wmav2) cannot be copied into MP4: in both cases it is
    // re-encoded whatever the tool does with it.
    const audio = made.noAudio ? ['-an'] : made.reencodeAudio || made.audioFilter || plan.ext === '.webm' || !sameContainer(input.name, plan.ext) ? [...(made.audioFilter ? ['-af', made.audioFilter] : []), ...plan.audio] : ['-c:a', 'copy'];
    try {
      await task.ffmpeg.exec([
        ...(made.before ?? []),
        '-i', inName,
        ...(made.inputs ?? []).flatMap((name) => ['-i', name]),
        ...(made.complex ? ['-filter_complex', made.complex, '-map', '[v]', '-map', '0:a?'] : ['-vf', made.filter ?? evenFilter]),
        ...plan.video,
        ...audio,
        ...plan.mux,
        outName,
      ]);
    }
    finally {
      await made.cleanup?.();
    }
    return mediaFile(await readOutput(task, outName), `${baseName(input)}_${suffix}${plan.ext}`, plan.mime);
  }, run);
}

const SNAPOTTER = 'https://github.com/snapotter-hq/SnapOtter/blob/8c438c33898148f63118c9318354d0b5dddbc3c2';

/** The `source` of a tool ported from SnapOtter's route file, pinned to the commit the code was copied from. */
export const snapotter = (route: string) => ({ original: `${SNAPOTTER}/apps/api/src/routes/tools/${route}.ts`, license: 'AGPL-3.0' as const });

/** Roboto Regular (already a dependency of Virki, as base64), decoded once and loaded only when a tool needs a font. */
let font: Promise<Uint8Array> | undefined;
function robotoBytes(): Promise<Uint8Array> {
  font ??= import('roboto-base64').then((module) => {
    const normal = (module as { normal?: string; default?: { normal: string } }).normal ?? (module as { default: { normal: string } }).default.normal;
    const binary = atob(normal);
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  });
  return font;
}

/** A font file in the engine, for `drawtext` (the core has no system fonts). */
async function fontFile(task: FFmpegTaskContext): Promise<string> {
  const name = task.tempFile('.ttf');
  await task.ffmpeg.writeFile(name, await robotoBytes());
  return name;
}

/** A folder holding the font, for libass (`subtitles=...:fontsdir=`). Call `close` when the command is done. */
async function openFontDir(task: FFmpegTaskContext): Promise<{ dir: string; family: string; close: () => Promise<void> }> {
  const dir = `/vkfonts-${crypto.randomUUID()}`;
  const file = `${dir}/Roboto.ttf`;
  await task.ffmpeg.createDir(dir);
  await task.ffmpeg.writeFile(file, await robotoBytes());
  return {
    dir,
    family: 'Roboto',
    close: async () => {
      await task.ffmpeg.deleteFile(file).catch(() => {});
      await task.ffmpeg.deleteDir(dir).catch(() => {});
    },
  };
}

/** The nine places a mark can go (top, middle or bottom; left, centre or right). */
const POSITIONS = ['tl', 'tc', 'tr', 'l', 'c', 'r', 'bl', 'bc', 'br'] as const;
