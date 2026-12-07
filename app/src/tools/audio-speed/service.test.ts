import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

beforeEach(() => engine.reset());

const song = () => new File(['audio'], 'My Song.mp3', { type: 'audio/mpeg' });

describe('audio-speed', () => {
  it('with the default options runs the original command and names the result after the input', async () => {
    const { result, progress } = await runTool('audio-speed', { file: song() });
    expect(engine.commands()).toEqual([['-i', '#1.mp3', '-filter:a', 'atempo=2', '-b:a', '192k', '-f', 'mp3', '#2.mp3']]);
    expect(result).toMatchObject({ status: 'ok', name: 'My Song-2x.mp3' });
    expect(result.blob?.type).toBe('audio/mp3');
    expect(progress).toEqual([0.5]);
  });

  it('chains atempo filters outside 0.5..2, as the original does', async () => {
    await runTool('audio-speed', { file: song() }, { speed: 5, outputFormat: 'aac' });
    expect(engine.commands()[0]).toEqual(['-i', '#1.mp3', '-filter:a', 'atempo=2.0,atempo=2.0,atempo=1.25', '-c:a', 'aac', '-b:a', '192k', '-f', 'adts', '#2.aac']);
  });

  it.each([0, -1, null])('refuses speed %s instead of looping forever', async (speed) => {
    const { result } = await runTool('audio-speed', { file: song() }, { speed });
    expect(result).toMatchObject({ status: 'error', error: { code: 'invalid-speed' } });
    expect(engine.execs).toEqual([]);
  });

  it('encodes wav with the original arguments', async () => {
    await runTool('audio-speed', { file: song() }, { outputFormat: 'wav' });
    expect(engine.commands()[0]).toEqual(['-i', '#1.mp3', '-filter:a', 'atempo=2', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2', '-f', 'wav', '#2.wav']);
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('audio-speed', { file: song() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });
});
