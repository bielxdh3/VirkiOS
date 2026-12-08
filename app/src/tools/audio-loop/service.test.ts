import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

beforeEach(() => engine.reset());

const song = () => new File(['audio'], 'My Song.mp3', { type: 'audio/mpeg' });

describe('audio-loop', () => {
  it('plays the audio twice by default, keeping format and type', async () => {
    const { result, progress } = await runTool('audio-loop', { file: song() });
    expect(engine.commands()).toEqual([['-stream_loop', '1', '-i', '#1.mp3', '-c', 'copy', '#2.mp3']]);
    expect(result).toMatchObject({ status: 'ok', name: 'looped_My Song.mp3' });
    expect(result.blob?.type).toBe('audio/mpeg');
    expect(progress).toEqual([0.5]);
  });

  it.each([null, 0, -3])('treats %s repetitions as 1, as the original field does', async (loops) => {
    await runTool('audio-loop', { file: song() }, { loops });
    expect(engine.commands()[0].slice(0, 2)).toEqual(['-stream_loop', '0']);
  });

  it('drops the decimals of the number of repetitions', async () => {
    await runTool('audio-loop', { file: song() }, { loops: 2.5 });
    expect(engine.commands()[0].slice(0, 2)).toEqual(['-stream_loop', '1']);
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('audio-loop', { file: song() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });
});
