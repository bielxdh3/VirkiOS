import { describe, expect, it } from 'vitest';
import { BOY_JB2_DJVU } from './fixtures';
import { EngineLoadError, convertDjvu } from './service';

// In its own file: djvu-rs cannot start twice, so a failed start would break every other test of the module.
describe('djvu-converter when the engine cannot start (found in review)', () => {
  it('says the engine failed, instead of blaming the file, every time', async () => {
    const file = () => new File([BOY_JB2_DJVU as BlobPart], 'boy.djvu');
    const broken = new Uint8Array([1, 2, 3]);
    await expect(convertDjvu(file(), { output: 'pdf', dpi: 72, wasm: broken })).rejects.toBeInstanceOf(EngineLoadError);
    await expect(convertDjvu(file(), { output: 'pdf', dpi: 72, wasm: broken })).rejects.toBeInstanceOf(EngineLoadError);
  });
});
