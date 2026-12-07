import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

beforeEach(() => engine.reset());

const song = () => new File(['audio'], 'My Song.mp3', { type: 'audio/mpeg' });

describe('audio-trim', () => {
  it('cuts the first minute to mp3 by default', async () => {
    const { result, progress } = await runTool('audio-trim', { file: song() });
    expect(engine.commands()).toEqual([['-i', '#1.mp3', '-ss', '00:00:00', '-to', '00:01:00', '-ar', '44100', '-ac', '2', '-b:a', '192k', '-f', 'mp3', '#2.mp3']]);
    expect(result).toMatchObject({ status: 'ok', name: 'My Song_trimmed.mp3' });
    expect(result.blob?.type).toBe('audio/mp3');
    expect(progress).toEqual([0.5]);
  });

  it.each([
    ['aac', ['-c:a', 'aac', '-b:a', '192k', '-f', 'adts']],
    ['wav', ['-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-f', 'wav']],
  ])('cuts the chosen stretch to %s', async (format, args) => {
    await runTool('audio-trim', { file: song() }, { startTime: '00:00:05', endTime: '00:00:09', outputFormat: format });
    expect(engine.commands()).toEqual([['-i', '#1.mp3', '-ss', '00:00:05', '-to', '00:00:09', ...args, `#2.${format}`]]);
  });

  it.each([
    ['00:01:00', '00:00:30'],
    ['00:00:30', '00:00:30'],
    ['1m30', '00:02:00'],
    ['00:00:00', ''],
  ])('refuses the stretch "%s" to "%s" and points at the times', async (startTime, endTime) => {
    const { result } = await runTool('audio-trim', { file: song() }, { startTime, endTime });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-time' } });
    expect(engine.execs).toEqual([]);
  });

  it.each([['90', '1:40'], ['0:00:01.5', '00:00:02']])('accepts the times "%s" to "%s"', async (startTime, endTime) => {
    const { result } = await runTool('audio-trim', { file: song() }, { startTime, endTime });
    expect(result.status).toBe('ok');
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('audio-trim', { file: song() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });
});
