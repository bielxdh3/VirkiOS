// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

describe('tool smoke output detection', () => {
  it('recognizes copyable result controls so they are not overwritten as inputs', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeOutputControls, 'smokeOutputControls should find copyable result fields').toBeTypeOf('function');
    if (!smokeOutput) return;

    document.body.innerHTML = `
      <div class="n-input"><input value="source text"></div>
      <div class="n-input">
        <textarea>converted text</textarea>
        <span class="n-input__suffix"><button aria-label="Copy"></button></span>
      </div>
    `;

    const fields = [...document.querySelectorAll('input, textarea')];
    expect(smokeOutput.smokeOutputControls(fields)).toEqual([{ index: 1, value: 'converted text' }]);
  });

  it('accepts a visible numeric result that is unchanged because the sample matches its default', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should accept an existing result value').toBeTypeOf('function');
    if (!smokeOutput) return;

    const snapshot = JSON.stringify({ text: '', values: ['4.282080945'] });
    expect(smokeOutput.hasSmokeOutput(snapshot, snapshot, true)).toBe(true);
  });

  it('rejects an unchanged snapshot with no result', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should be available').toBeTypeOf('function');
    if (!smokeOutput) return;

    const snapshot = JSON.stringify({ text: '', values: [] });
    expect(smokeOutput.hasSmokeOutput(snapshot, snapshot, true)).toBe(false);
  });

  it('accepts a changed non-empty text result', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should be available').toBeTypeOf('function');
    if (!smokeOutput) return;

    expect(smokeOutput.hasSmokeOutput('{"text":"","values":[]}', '{"text":"converted","values":[]}', true)).toBe(true);
  });
});
