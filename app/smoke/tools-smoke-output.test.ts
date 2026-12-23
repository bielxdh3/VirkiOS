// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

describe('tool smoke output detection', () => {
  it('does not credit a no-op conversion with the preview shown on upload', async () => {
    const { hasSmokeOutput, serializeSmokeOutputSnapshot, smokeFileBaseline } = await import('./tools-smoke-output');
    const empty = serializeSmokeOutputSnapshot('', []);
    const selected = serializeSmokeOutputSnapshot('sample.png', []);
    const preview = serializeSmokeOutputSnapshot('sample.png', ['1x1:blob:preview']);
    const processed = serializeSmokeOutputSnapshot('', ['1x1:blob:converted']);
    // The preview renders after the filename; the convert button then does nothing.
    const run = async (action: string | undefined, afterUpload = preview, actionExpected = action !== undefined) => {
      const states = [selected, afterUpload];
      const snapshot = async () => states.length > 1 ? states.shift()! : states[0];
      const found = await smokeFileBaseline({
        beforeUpload: empty,
        snapshot,
        wait: async () => {},
        findAction: async () => action,
        hasAction: async () => actionExpected,
      });
      return hasSmokeOutput(found.baseline, await snapshot());
    };

    await expect(run('Convert')).resolves.toBe(false);
    await expect(run(undefined, preview, true)).resolves.toBe(false);
    // A real output created by upload is still accepted for auto-processing tools.
    await expect(run(undefined, processed, false)).resolves.toBe(true);
  });

  it('waits for a delayed file action while the upload preview stays unchanged', async () => {
    const { hasSmokeOutput, serializeSmokeOutputSnapshot, smokeFileBaseline } = await import('./tools-smoke-output');
    const beforeUpload = serializeSmokeOutputSnapshot('', []);
    const uploadedPreview = serializeSmokeOutputSnapshot('sample.csv', []);
    let polls = 0;
    const result = await smokeFileBaseline({
      beforeUpload,
      snapshot: async () => uploadedPreview,
      wait: async () => { polls += 1; },
      findAction: async () => polls >= 2 ? 'Convert' : undefined,
      hasAction: async () => true,
      maxPolls: 3,
    });

    expect(result.action).toBe('Convert');
    expect(result.baseline).toBe(uploadedPreview);
    expect(hasSmokeOutput(result.baseline, uploadedPreview)).toBe(false);
  });

  it('keeps the upload baseline for file tools without a delayed action contract', async () => {
    const { serializeSmokeOutputSnapshot, smokeFileBaseline } = await import('./tools-smoke-output');
    const beforeUpload = serializeSmokeOutputSnapshot('', []);
    const uploadedPreview = serializeSmokeOutputSnapshot('sample.csv', []);
    const result = await smokeFileBaseline({
      beforeUpload,
      snapshot: async () => uploadedPreview,
      wait: async () => {},
      findAction: async () => undefined,
    });

    expect(result.baseline).toBe(beforeUpload);
  });

  it('includes editable values for tools whose generated output lives in inputs', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeIncludesEditableValues, 'smokeIncludesEditableValues should identify editable output tools').toBeTypeOf('function');
    if (!smokeOutput) return;

    expect(smokeOutput.smokeIncludesEditableValues('/paste-as-markdown')).toBe(true);
    expect(smokeOutput.smokeIncludesEditableValues('/bip39-generator')).toBe(true);
    expect(smokeOutput.smokeIncludesEditableValues('/markdown-editor')).toBe(true);
    expect(smokeOutput.smokeIncludesEditableValues('/unicode-formatter')).toBe(false);
    expect(smokeOutput.smokeIncludesEditableValues('/ipv6-address-converter')).toBe(false);
  });

  it('accepts only the selection the Bold button really transformed', async () => {
    const { isSmokeBoldTransform } = await import('./tools-smoke-output');
    const { formatTextPart } = await import('../src/tools/unicode-formatter/unicode-formatter.service');
    const sample = 'Virki Unicode 42';

    expect(isSmokeBoldTransform(sample, formatTextPart(sample, 0, sample.length, 'sansBold', {}).text)).toBe(true);
    expect(isSmokeBoldTransform(sample, sample)).toBe(false);
    expect(isSmokeBoldTransform(sample, 'something else')).toBe(false);
  });

  it('serializes value-only snapshots consistently for calculator polls', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const serialize = Reflect.get(smokeOutput ?? {}, 'serializeSmokeOutputSnapshot') as
      | ((text: string, values: readonly string[], includeText: boolean) => string)
      | undefined;
    expect(serialize, 'serializeSmokeOutputSnapshot should keep a stable snapshot shape').toBeTypeOf('function');
    if (!serialize) return;

    const before = serialize('static calculator labels', ['4.28'], false);
    const after = serialize('static calculator labels', ['4.28'], false);

    expect(before).toBe(JSON.stringify({ text: '', values: ['4.28'] }));
    expect(after).toBe(before);
    expect(serialize('', ['4.29'], false)).not.toBe(before);
  });

  it('recognizes copyable result controls so they are not overwritten as inputs', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeOutputControls, 'smokeOutputControls should find copyable result fields').toBeTypeOf('function');
    if (!smokeOutput) return;

    document.body.innerHTML = `
      <div class="c-input-text"><div class="input-wrapper"><input value="source text"></div></div>
      <div class="c-input-text">
        <div class="input-wrapper">
        <textarea>converted text</textarea>
        <span class="n-input__suffix"><button aria-label="Copy"></button></span>
        </div>
      </div>
      <div class="c-input-text">
        <div class="input-wrapper">
          <input value="calculator result">
          <span class="n-input__suffix"><button><svg class="icon-tabler-copy"></svg></button></span>
        </div>
      </div>
      <div class="c-input-text">
        <div class="input-wrapper">
          <input value="component copy result">
          <div class="tooltip-wrapper">
            <div><button class="c-button circle"><svg></svg></button></div>
            <div>Copy</div>
          </div>
        </div>
      </div>
      <div class="c-input-text">
        <div class="input-wrapper">
          <input value="source with clear button">
          <button class="c-button circle" aria-label="Clear input"><svg></svg></button>
        </div>
      </div>
    `;

    const fields = [...document.querySelectorAll('input, textarea')];
    expect(smokeOutput.smokeOutputControls(fields)).toEqual([
      { index: 1, value: 'converted text' },
      { index: 2, value: 'calculator result' },
      { index: 3, value: 'component copy result' },
    ]);
  });

  it('keeps the BIP39 entropy control editable while protecting the generated mnemonic output', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeOutputControls, 'smokeOutputControls should distinguish the BIP39 source input').toBeTypeOf('function');
    if (!smokeOutput) return;

    const controls = [
      { index: 0, value: '000102030405060708090a0b0c0d0e0f', copyable: true, hint: 'Entropy (seed)' },
      { index: 1, value: 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about', copyable: true, hint: 'Passphrase (mnemonic)' },
    ];

    expect(smokeOutput.smokeOutputControls(controls, '/bip39-generator')).toEqual([
      { index: 1, value: controls[1].value },
    ]);
  });

  it('identifies BIP39 entropy and mnemonic fields from their values when labels are absent', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeOutputControls, 'smokeOutputControls should protect generated BIP39 output').toBeTypeOf('function');
    if (!smokeOutput) return;

    const controls = [
      { index: 0, value: '00000000000000000000000000000000', copyable: true },
      { index: 1, value: 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about', copyable: false },
    ];

    expect(smokeOutput.smokeOutputControls(controls, '/bip39-generator')).toEqual([
      { index: 1, value: controls[1].value },
    ]);
  });

  it('keeps one HDD capacity field editable while protecting the remaining converted values', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.smokeOutputControls, 'smokeOutputControls should preserve an HDD source field').toBeTypeOf('function');
    if (!smokeOutput) return;

    const controls = [
      { index: 0, value: '1000000000', copyable: true, hint: 'kB' },
      { index: 1, value: '976562500', copyable: true, hint: 'KiB' },
    ];

    expect(smokeOutput.smokeOutputControls(controls, '/hdd-calculator')).toEqual([
      { index: 1, value: controls[1].value },
    ]);
  });

  it('accepts a visible numeric result that is unchanged because the sample matches its default', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should accept an existing result value').toBeTypeOf('function');
    if (!smokeOutput) return;

    const snapshot = JSON.stringify({ text: '', values: ['4.282080945'] });
    expect(smokeOutput.hasSmokeOutput(snapshot, snapshot, true)).toBe(true);
  });

  it('requires calculator output to change when numeric inputs change', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const hasSmokeCalculatorOutput = Reflect.get(smokeOutput ?? {}, 'hasSmokeCalculatorOutput') as
      | ((before: string, after: string, inputsChanged: boolean) => boolean)
      | undefined;
    expect(hasSmokeCalculatorOutput, 'hasSmokeCalculatorOutput should distinguish changed inputs').toBeTypeOf('function');
    if (!hasSmokeCalculatorOutput) return;

    const before = JSON.stringify({ text: 'BMI calculator', values: [] });
    const unchangedOutput = JSON.stringify({ text: 'BMI calculator', values: [] });
    const changedOutput = JSON.stringify({ text: 'BMI calculator\nBMI: 20', values: [] });
    const identifiedDefault = JSON.stringify({ text: '', values: ['20'] });

    expect(hasSmokeCalculatorOutput(before, unchangedOutput, true)).toBe(false);
    expect(hasSmokeCalculatorOutput(before, changedOutput, true)).toBe(true);
    expect(hasSmokeCalculatorOutput(identifiedDefault, identifiedDefault, false)).toBe(true);
  });

  it('does not accept a stale calculator result from an earlier output-change signal', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const hasSmokeFunctionalEvidence = Reflect.get(smokeOutput ?? {}, 'hasSmokeFunctionalEvidence') as
      | ((evidence: {
        kind: string;
        before: string;
        after: string;
        calculatorInputsChanged: boolean;
        changedUnitOutput: boolean;
        downloaded: boolean;
        outputChanged: boolean;
      }) => boolean)
      | undefined;
    expect(hasSmokeFunctionalEvidence, 'calculator evidence should use the final result snapshot').toBeTypeOf('function');
    if (!hasSmokeFunctionalEvidence) return;

    const staleResult = JSON.stringify({ text: 'BMI: 20', values: [] });
    expect(hasSmokeFunctionalEvidence({
      kind: 'calculator',
      before: staleResult,
      after: staleResult,
      calculatorInputsChanged: true,
      changedUnitOutput: false,
      downloaded: false,
      outputChanged: true,
    })).toBe(false);
  });

  it('does not accept unchanged calculator labels as a calculated result', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should be available').toBeTypeOf('function');
    if (!smokeOutput) return;

    const snapshot = JSON.stringify({ text: 'Calculator help: enter values to see a result.', values: [] });
    expect(smokeOutput.hasSmokeOutput(snapshot, snapshot, true)).toBe(false);
  });

  it('requires calculator output to come from an identified result field', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should require an identified result field').toBeTypeOf('function');
    if (!smokeOutput) return;

    const snapshot = JSON.stringify(['Calculator help: enter values to see a result.']);
    expect(smokeOutput.hasSmokeOutput(snapshot, snapshot, true)).toBe(false);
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

    expect(smokeOutput.hasSmokeOutput('{"text":"","values":[]}', '{"text":"converted","values":[]}')).toBe(true);
  });

  it('recognizes file-tool status text that changes after an upload baseline', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should detect changed file results').toBeTypeOf('function');
    if (!smokeOutput) return;

    const afterUpload = '{"text":"Merge CSV\\nsample.csv","values":[]}';
    const afterMerge = '{"text":"Merge CSV\\nsample.csv\\nMerged file ready","values":[]}';

    expect(smokeOutput.hasSmokeOutput(afterUpload, afterMerge)).toBe(true);
    expect(smokeOutput.hasSmokeOutput(afterUpload, afterUpload)).toBe(false);
  });

  it('does not count a progress message as functional evidence', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    expect(smokeOutput?.hasSmokeOutput, 'hasSmokeOutput should reject progress-only changes').toBeTypeOf('function');
    const hasSmokeFunctionalEvidence = Reflect.get(smokeOutput ?? {}, 'hasSmokeFunctionalEvidence') as
      | ((evidence: {
        kind: string;
        before: string;
        after: string;
        calculatorInputsChanged: boolean;
        changedUnitOutput: boolean;
        downloaded: boolean;
        outputChanged: boolean;
      }) => boolean)
      | undefined;
    expect(hasSmokeFunctionalEvidence, 'functional evidence should reject progress-only changes').toBeTypeOf('function');
    if (!smokeOutput) return;

    const afterUpload = '{"text":"Merge CSV\\nsample.csv","values":[]}';
    const whileProcessing = '{"text":"Merge CSV\\nsample.csv\\nProcessing...","values":[]}';
    const completed = '{"text":"Merge CSV\\nsample.csv\\nMerged file ready","values":[]}';

    expect(smokeOutput.hasSmokeOutput(afterUpload, whileProcessing)).toBe(false);
    expect(hasSmokeFunctionalEvidence?.({
      kind: 'generator',
      before: afterUpload,
      after: whileProcessing,
      calculatorInputsChanged: false,
      changedUnitOutput: false,
      downloaded: false,
      outputChanged: true,
    })).toBe(false);
    expect(hasSmokeFunctionalEvidence?.({
      kind: 'generator',
      before: afterUpload,
      after: completed,
      calculatorInputsChanged: false,
      changedUnitOutput: false,
      downloaded: false,
      outputChanged: true,
    })).toBe(true);
  });

  it('does not treat a changing progress percentage as output', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const serialize = Reflect.get(smokeOutput ?? {}, 'serializeSmokeOutputSnapshot') as
      | ((text: string, values: readonly string[], includeText: boolean, progressText: readonly string[]) => string)
      | undefined;
    expect(serialize, 'serializeSmokeOutputSnapshot should identify progress regions').toBeTypeOf('function');
    if (!smokeOutput || !serialize) return;

    const before = serialize('Remove background\n0%', [], true, ['0%']);
    const processing = serialize('Remove background\n38%', [], true, ['38%']);
    const processingValue = serialize('Remove background\n38%', ['38%'], true, ['38%']);
    const finished = serialize('Remove background\nBackground removed', [], true, []);
    const percentageResult = serialize('Percentage result\n38%', [], true, []);

    expect(smokeOutput.hasSmokeOutput(before, processing)).toBe(false);
    expect(smokeOutput.hasSmokeOutput(before, processingValue)).toBe(false);
    expect(smokeOutput.hasSmokeOutput(before, finished)).toBe(true);
    expect(smokeOutput.hasSmokeOutput(before, percentageResult)).toBe(true);
  });

  it('fails an interactive action that was exposed but produced no evidence', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const status = Reflect.get(smokeOutput ?? {}, 'smokeFunctionalStatus') as
      | ((kind: string, actionAvailable: boolean, hasEvidence: boolean) => 'passed' | 'failed' | 'skipped')
      | undefined;
    expect(status, 'smokeFunctionalStatus should distinguish an exposed no-op action').toBeTypeOf('function');
    if (!status) return;

    expect(status('interactive', false, false)).toBe('skipped');
    expect(status('interactive', true, false)).toBe('failed');
    expect(status('interactive', true, true)).toBe('passed');
    expect(status('text', false, false)).toBe('failed');
  });

  it('accepts a repeated interactive result only when the output was refreshed', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const hasSmokeFunctionalEvidence = Reflect.get(smokeOutput ?? {}, 'hasSmokeFunctionalEvidence') as
      | ((evidence: {
        kind: string;
        before: string;
        after: string;
        calculatorInputsChanged: boolean;
        changedUnitOutput: boolean;
        downloaded: boolean;
        sameValueOutputRefreshed: boolean;
      }) => boolean)
      | undefined;
    expect(hasSmokeFunctionalEvidence, 'interactive evidence should accept a refreshed repeated value').toBeTypeOf('function');
    if (!hasSmokeFunctionalEvidence) return;

    const sameResult = JSON.stringify({ text: 'Heads', values: [] });
    const evidence = (sameValueOutputRefreshed: boolean) => hasSmokeFunctionalEvidence({
      kind: 'interactive',
      before: sameResult,
      after: sameResult,
      calculatorInputsChanged: false,
      changedUnitOutput: false,
      downloaded: false,
      sameValueOutputRefreshed,
    });

    expect(evidence(false)).toBe(false);
    expect(evidence(true)).toBe(true);
    expect(hasSmokeFunctionalEvidence({
      kind: 'interactive',
      before: JSON.stringify({ text: '', values: [] }),
      after: JSON.stringify({ text: '', values: [] }),
      calculatorInputsChanged: false,
      changedUnitOutput: false,
      downloaded: false,
      sameValueOutputRefreshed: true,
    })).toBe(false);
  });

  it('recognizes a computed number in another unit field after changing the source field', async () => {
    const smokeOutput = await import('./tools-smoke-output').catch(() => undefined);
    const hasChangedPeerValue = Reflect.get(smokeOutput ?? {}, 'hasChangedPeerValue') as
      | ((before: readonly string[], after: readonly string[], sourceIndex?: number) => boolean)
      | undefined;
    expect(hasChangedPeerValue, 'hasChangedPeerValue should detect computed peer fields').toBeTypeOf('function');
    if (!hasChangedPeerValue) return;

    expect(hasChangedPeerValue(['0', '0'], ['2', '4.28'], 0)).toBe(true);
    expect(hasChangedPeerValue(['0', '0'], ['2', '0'], 0)).toBe(false);
    expect(hasChangedPeerValue(['1', '3'], ['2', '0'], 0)).toBe(false);
  });
});
