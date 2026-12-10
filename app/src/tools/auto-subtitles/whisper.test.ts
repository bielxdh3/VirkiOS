import { describe, expect, it } from 'vitest';
import { ModelDownloadError, loadRecognizer } from './whisper';

describe('whisper model loading (found in review)', () => {
  it('says "model download" only when loading the model failed, and tries again next time', async () => {
    let calls = 0;
    const factory = async () => {
      calls++;
      if (calls === 1) {
        throw new Error('Failed to fetch');
      }
      return (async () => ({ chunks: [] })) as never;
    };
    await expect(loadRecognizer('tiny', undefined, factory)).rejects.toBeInstanceOf(ModelDownloadError);
    await expect(loadRecognizer('tiny', undefined, factory)).resolves.toBeTypeOf('function');
    expect(calls).toBe(2);
  });

  it('does not blame the internet for other errors (such as running out of memory)', async () => {
    const recognizer = loadRecognizer('base', undefined, async () => (async () => {
      throw new Error('Failed to allocate memory');
    }) as never);
    const run = await recognizer;
    await expect(run(new Float32Array(1), {})).rejects.not.toBeInstanceOf(ModelDownloadError);
  });
});
