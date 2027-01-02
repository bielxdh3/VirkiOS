import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

beforeEach(() => engine.reset());

// Same three cases as OmniTools' extract-audio.service.test.ts (which mocked the service itself).
const video = () => new File(['video'], 'test.mp4', { type: 'video/mp4' });
const webmVideo = () => new File(['video'], 'test.webm', { type: 'video/webm' });

describe('extract-audio', () => {
  it('copies the AAC stream to ADTS without recompressing it', async () => {
    const { result } = await runTool('extract-audio', { file: video() });
    expect(engine.commands()).toEqual([['-i', '#1.mp4', '-vn', '-c:a', 'copy', '-f', 'adts', '#2.aac']]);
    expect(result).toMatchObject({ status: 'ok', name: 'test_audio.aac' });
    expect(result.blob?.type).toBe('audio/aac');
  });

  it('encodes a non-AAC track when stream copy cannot write ADTS', async () => {
    engine.failNextLog = 'Audio codec is not supported in ADTS';
    const { result, progress } = await runTool('extract-audio', { file: webmVideo() });
    expect(engine.commands()).toEqual([
      ['-i', '#1.webm', '-vn', '-c:a', 'copy', '-f', 'adts', '#2.aac'],
      ['-i', '#1.webm', '-vn', '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', '#2.aac'],
    ]);
    expect(result).toMatchObject({ status: 'ok', name: 'test_audio.aac' });
    expect(result.blob?.type).toBe('audio/aac');
    expect(progress).toEqual([0.5]);
  });

  it.each([
    ['mp3', ['-ar', '44100', '-ac', '2', '-b:a', '192k', '-f', 'mp3']],
    ['wav', ['-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-f', 'wav']],
  ])('extracts %s', async (format, args) => {
    const { result } = await runTool('extract-audio', { file: video() }, { outputFormat: format });
    expect(engine.commands()).toEqual([['-i', '#1.mp4', '-vn', ...args, `#2.${format}`]]);
    expect(result.name).toBe(`test_audio.${format}`);
    expect(result.blob?.type).toBe(`audio/${format}`);
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('extract-audio', { file: video() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });
});
