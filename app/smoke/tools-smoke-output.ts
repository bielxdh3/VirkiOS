export const smokeOutputGroupSelector = '.c-input-text';
export const smokeProgressSelector = 'progress, [role="progressbar"], [aria-valuenow], [class*="progress" i]';
// InputCopyable's suffix action is an unlabeled circular CButton in this wrapper.
export const smokeOutputCopyButtonSelector = 'button[aria-label*="copy" i], button[title*="copy" i], button [class*="copy"], .input-wrapper button.c-button.circle:not([aria-label]):not([title])';

export function smokeIncludesEditableValues(routePath: string): boolean {
  return ['/paste-as-markdown', '/bip39-generator', '/markdown-editor'].includes(routePath);
}

/** True only when every ASCII letter and digit became its Unicode styled form. */
export function isSmokeBoldTransform(source: string, result: string): boolean {
  return !/[a-z0-9]/i.test(result) && result.normalize('NFKC') === source;
}

export function serializeSmokeOutputSnapshot(text: string, values: readonly string[], includeText = true, progressText: readonly string[] = []): string {
  const progressLines = new Set(progressText.flatMap((value) => value.split(/\r?\n/).map((line) => line.trim())).filter(Boolean));
  return JSON.stringify({
    text: includeText ? withoutProgressText(text, progressLines) : '',
    values: values.filter((value) => !progressLines.has(value.trim())),
  });
}

// With an action button only the click may count, so the baseline is the page after the upload has settled;
// otherwise a filename or preview shown on selection passes a button that does nothing.
// Keep waiting for an action when a file tool has a delayed action contract and its upload preview stabilizes first.
// File tools without that contract retain the upload baseline behavior used by their existing smoke flows.
export async function smokeFileBaseline<T>({ beforeUpload, snapshot, wait, findAction, hasAction, maxPolls = 10 }: {
  beforeUpload: string;
  snapshot: () => Promise<string>;
  wait: () => Promise<unknown>;
  findAction: () => Promise<T | undefined>;
  hasAction?: () => Promise<boolean>;
  maxPolls?: number;
}): Promise<{ action: T | undefined; baseline: string }> {
  let uploaded = await snapshot();
  if (!hasAction) {
    for (let poll = 0; poll < maxPolls; poll += 1) {
      await wait();
      const next = await snapshot();
      if (next === uploaded) break;
      uploaded = next;
    }
    const action = await findAction();
    return { action, baseline: action === undefined ? beforeUpload : uploaded };
  }

  for (let poll = 0; poll < maxPolls; poll += 1) {
    await wait();
    const next = await snapshot();
    if (next !== uploaded) uploaded = next;
    const action = await findAction();
    if (action !== undefined) return { action, baseline: uploaded };
    if (!await hasAction() && hasSmokeOutput(beforeUpload, uploaded, true)) {
      return { action: undefined, baseline: beforeUpload };
    }
  }
  const action = await findAction();
  if (action !== undefined) return { action, baseline: uploaded };
  const actionExpected = await hasAction();
  return {
    action,
    baseline: !actionExpected && hasSmokeOutput(beforeUpload, uploaded, true) ? beforeUpload : uploaded,
  };
}

type SmokeOutputDescriptor = { index: number; value: string; copyable: boolean; hint?: string };

export function smokeOutputControls(fields: readonly (Element | SmokeOutputDescriptor)[], routePath = ''): { index: number; value: string }[] {
  const controls = fields.flatMap((field, index) => {
    if ('copyable' in field) {
      const value = field.value.trim();
      if (routePath === '/bip39-generator') {
        const sourceInput = /entropy|seed/i.test(field.hint ?? '') || /^[\da-f]{32,64}$/i.test(value);
        const mnemonicOutput = /mnemonic|passphrase/i.test(field.hint ?? '') || value.split(/\s+/).length >= 12;
        if (sourceInput) return [];
        if (mnemonicOutput) return [{ index: field.index, value }];
      }
      if (routePath === '/hdd-calculator' && field.index === 0) return [];
      return field.copyable ? [{ index: field.index, value }] : [];
    }

    const control = field as HTMLInputElement | HTMLTextAreaElement;
    const group = control.closest(smokeOutputGroupSelector);
    return group?.querySelector(smokeOutputCopyButtonSelector)
      ? [{ index, value: control.value.trim() }]
      : [];
  });
  return controls;
}

function hasVisibleValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  return Boolean(value);
}

function withoutProgressText(text: string, progressLines: ReadonlySet<string> = new Set<string>()): string {
  return text.split(/\r?\n/)
    .filter((line) => {
      const value = line.trim();
      return value.length > 0 && !progressLines.has(value)
        && !/^(?:processing|loading|converting|working|please wait|carregando|processando|convertendo|aguarde)(?:[.\s\u2026]*)$/i.test(value);
    })
    .join('\n')
    .trim();
}

function normalizeSmokeSnapshot(snapshot: string): string {
  try {
    const parsed = JSON.parse(snapshot) as { text?: unknown };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return snapshot;
    return JSON.stringify({ ...parsed, text: typeof parsed.text === 'string' ? withoutProgressText(parsed.text) : parsed.text });
  }
  catch {
    return withoutProgressText(snapshot);
  }
}

function hasSnapshotOutput(snapshot: string, requireIdentifiedOutput: boolean): boolean {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (Array.isArray(parsed)) return !requireIdentifiedOutput && parsed.some(hasVisibleValue);
    if (!parsed || typeof parsed !== 'object') return hasVisibleValue(parsed);

    const result = parsed as { text?: unknown; values?: unknown };
    const text = typeof result.text === 'string' ? withoutProgressText(result.text) : result.text;
    if (requireIdentifiedOutput) return Array.isArray(result.values) && result.values.some(hasVisibleValue);
    return hasVisibleValue(text) || (Array.isArray(result.values) && result.values.some(hasVisibleValue));
  } catch {
    return !requireIdentifiedOutput && snapshot.trim().length > 0;
  }
}

export function hasSmokeOutput(before: string, after: string, requireIdentifiedOutput = false): boolean {
  return hasSnapshotOutput(after, requireIdentifiedOutput)
    && (normalizeSmokeSnapshot(before) !== normalizeSmokeSnapshot(after) || requireIdentifiedOutput);
}

export function hasSmokeCalculatorOutput(before: string, after: string, inputsChanged: boolean): boolean {
  return hasSnapshotOutput(after, false)
    && (before !== after || (!inputsChanged && hasSnapshotOutput(after, true)));
}

type SmokeFunctionalEvidence = {
  kind: string;
  before: string;
  after: string;
  calculatorInputsChanged: boolean;
  changedUnitOutput: boolean;
  downloaded: boolean;
  sameValueOutputRefreshed?: boolean;
};

export function hasSmokeFunctionalEvidence({
  kind,
  before,
  after,
  calculatorInputsChanged,
  changedUnitOutput,
  downloaded,
  sameValueOutputRefreshed = false,
}: SmokeFunctionalEvidence): boolean {
  const outputEvidence = kind === 'calculator'
    ? hasSmokeCalculatorOutput(before, after, calculatorInputsChanged)
    : hasSmokeOutput(before, after);
  const repeatedOutputEvidence = kind === 'interactive'
    && sameValueOutputRefreshed
    && normalizeSmokeSnapshot(before) === normalizeSmokeSnapshot(after)
    && hasSnapshotOutput(after, false);
  return downloaded || changedUnitOutput || outputEvidence || repeatedOutputEvidence;
}

export function smokeFunctionalStatus(kind: string, actionAvailable: boolean, hasEvidence: boolean): 'passed' | 'failed' | 'skipped' {
  if (hasEvidence) return 'passed';
  return kind === 'interactive' && !actionAvailable ? 'skipped' : 'failed';
}

export function hasChangedPeerValue(before: readonly string[], after: readonly string[], sourceIndex = 0): boolean {
  return after.some((value, index) => {
    if (index === sourceIndex) return false;
    const current = value.trim();
    const previous = before[index]?.trim() ?? '';
    const currentNumber = Number(current);
    const previousNumber = Number(previous);
    return current !== ''
      && Number.isFinite(currentNumber)
      && currentNumber !== 0
      && (previous === '' || !Number.isFinite(previousNumber) || currentNumber !== previousNumber);
  });
}
