import { beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, runTool } from '../_omni-utils/fake-ffmpeg';
import './index';

vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'));

beforeEach(() => engine.reset());

const files = () => [new File(['a'], 'a.mp3', { type: 'audio/mpeg' }), new File(['b'], 'b.wav', { type: 'audio/wav' })];

describe('merge-audio', () => {
  it('turns each file into wav, concatenates in order and encodes mp3 by default', async () => {
    const { result, progress } = await runTool('merge-audio', { files: files() });
    const wav = ['-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2'];
    // #1 = file list, #2 = concatenated wav, #3 = output (reserved first, as in the original).
    const commands = engine.commands();
    expect(commands.map((c) => c.at(-1)!.split('.').at(-1))).toEqual(['wav', 'wav', 'wav', 'mp3']);
    expect(commands[0].slice(2, -1)).toEqual(wav);
    expect(commands[1].slice(2, -1)).toEqual(wav);
    expect(commands[0][1]).toMatch(/\.mp3$/);
    expect(commands[1][1]).toMatch(/\.wav$/);
    expect(commands[2].slice(0, 5)).toEqual(['-f', 'concat', '-safe', '0', '-i']);
    expect(commands[2].slice(6, 8)).toEqual(['-c', 'copy']);
    expect(commands[3].slice(2, -1)).toEqual(['-b:a', '192k', '-f', 'mp3']);
    const list = [...engine.written.entries()].find(([name]) => name.endsWith('.txt'))![1];
    expect(list).toBe(`file '${engine.execs[0].at(-1)}'\nfile '${engine.execs[1].at(-1)}'`);
    expect(result).toMatchObject({ status: 'ok', name: 'merged_audio.mp3' });
    expect(result.blob?.type).toBe('audio/mp3');
    expect(progress.length).toBe(4);
  });

  it('skips the last encoding for wav', async () => {
    const { result } = await runTool('merge-audio', { files: files() }, { outputFormat: 'wav' });
    expect(engine.execs).toHaveLength(3);
    expect(result.name).toBe('merged_audio.wav');
  });

  it('encodes aac with the original arguments', async () => {
    await runTool('merge-audio', { files: files() }, { outputFormat: 'aac' });
    expect(engine.commands()[3].slice(2, -1)).toEqual(['-c:a', 'aac', '-b:a', '192k', '-f', 'adts']);
  });

  it('stops before running anything when already cancelled', async () => {
    const aborted = new AbortController();
    aborted.abort();
    await runTool('merge-audio', { files: files() }, {}, aborted.signal);
    expect(engine.execs).toEqual([]);
  });
});
