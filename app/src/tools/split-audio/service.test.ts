// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { unzipSync } from 'fflate';
import { splitBoundaries } from './service';

describe('splitBoundaries', () => {
  it('cuts every N seconds', () => {
    expect(splitBoundaries(100, { mode: 'time', segmentS: 40 })).toEqual([[0, 40], [40, 80], [80, 100]]);
  });

  it('cuts equal parts', () => {
    expect(splitBoundaries(90, { mode: 'parts', parts: 3 })).toEqual([[0, 30], [30, 60], [60, 90]]);
  });

  it('joins a tail too short to be a file to the part before it', () => {
    expect(splitBoundaries(120.05, { mode: 'time', segmentS: 60 })).toEqual([[0, 60], [60, 120.05]]);
  });

  it('has nothing to cut when the audio fits in one part', () => {
    expect(splitBoundaries(30, { mode: 'time', segmentS: 60 })).toEqual([]);
  });
});

describe('split-audio', () => {
  it('cuts each part from the original and zips them', async () => {
    fake.probe = probeOf({ duration: 100 });
    const r = await runTool('split-audio', { file: media('song.mp3', 'audio/mpeg') }, { segment: 40 }).result;
    expect(fake.exec).toEqual([
      ['-ss', '0', '-to', '40', '-i', 't1.mp3', '-vn', '-c', 'copy', 't3.mp3'],
      ['-ss', '40', '-to', '80', '-i', 't1.mp3', '-vn', '-c', 'copy', 't4.mp3'],
      ['-ss', '80', '-to', '100', '-i', 't1.mp3', '-vn', '-c', 'copy', 't5.mp3'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'song_parts.zip' });
    expect(Object.keys(unzipSync(new Uint8Array(await r.blob!.arrayBuffer())))).toEqual(['song_part-1.mp3', 'song_part-2.mp3', 'song_part-3.mp3']);
  });

  it('encodes FLAC parts again so each header has its own length', async () => {
    await runTool('split-audio', { file: media('a.flac', 'audio/flac') }, { mode: 'parts', parts: 2 }).result;
    expect(fake.exec[0]).toContain('flac');
    expect(fake.exec[0]).not.toContain('copy');
  });

  it('encodes PCM parts again with their own codec so each cut is exact', async () => {
    fake.probe = probeOf({ duration: 10, audio: { codec: 'pcm_s24le' } });
    await runTool('split-audio', { file: media('a.wav', 'audio/wav') }, { mode: 'parts', parts: 2 }).result;
    expect(fake.exec[0].join(' ')).toContain('-c:a pcm_s24le');
  });

  it('says so when there is nothing to split', async () => {
    fake.probe = probeOf({ duration: 10 });
    expect(await runTool('split-audio', { file: media('a.mp3', 'audio/mpeg') }, { segment: 60 }).result).toMatchObject({ status: 'error', error: { code: 'nothing-to-split' } });
  });

  it('refuses too many parts', async () => {
    fake.probe = probeOf({ duration: 3600 });
    expect(await runTool('split-audio', { file: media('a.mp3', 'audio/mpeg') }, { segment: 10 }).result).toMatchObject({ status: 'error', error: { code: 'too-many-parts' } });
    expect(fake.exec).toEqual([]);
  });
});
