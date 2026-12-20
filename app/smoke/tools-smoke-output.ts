export const smokeOutputGroupSelector = '.c-input-text';
// InputCopyable's suffix action is an unlabeled circular CButton in this wrapper.
export const smokeOutputCopyButtonSelector = 'button[aria-label*="copy" i], button[title*="copy" i], button [class*="copy"], .input-wrapper button.c-button.circle:not([aria-label]):not([title])';

export function serializeSmokeOutputSnapshot(text: string, values: readonly string[], includeText = true): string {
  return JSON.stringify({ text: includeText ? text : '', values });
}

type SmokeOutputDescriptor = { index: number; value: string; copyable: boolean };

export function smokeOutputControls(fields: readonly (Element | SmokeOutputDescriptor)[]): { index: number; value: string }[] {
  return fields.flatMap((field, index) => {
    if ('copyable' in field) {
      return field.copyable ? [{ index: field.index, value: field.value.trim() }] : [];
    }

    const control = field as HTMLInputElement | HTMLTextAreaElement;
    const group = control.closest(smokeOutputGroupSelector);
    return group?.querySelector(smokeOutputCopyButtonSelector)
      ? [{ index, value: control.value.trim() }]
      : [];
  });
}

function hasVisibleValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  return Boolean(value);
}

function hasSnapshotOutput(snapshot: string, requireIdentifiedOutput: boolean): boolean {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (Array.isArray(parsed)) return !requireIdentifiedOutput && parsed.some(hasVisibleValue);
    if (!parsed || typeof parsed !== 'object') return hasVisibleValue(parsed);

    const result = parsed as { text?: unknown; values?: unknown };
    if (requireIdentifiedOutput) return Array.isArray(result.values) && result.values.some(hasVisibleValue);
    return hasVisibleValue(result.text) || (Array.isArray(result.values) && result.values.some(hasVisibleValue));
  } catch {
    return !requireIdentifiedOutput && snapshot.trim().length > 0;
  }
}

export function hasSmokeOutput(before: string, after: string, requireIdentifiedOutput = false): boolean {
  return hasSnapshotOutput(after, requireIdentifiedOutput) && (before !== after || requireIdentifiedOutput);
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
  outputChanged: boolean;
};

export function hasSmokeFunctionalEvidence({
  kind,
  before,
  after,
  calculatorInputsChanged,
  changedUnitOutput,
  downloaded,
  outputChanged,
}: SmokeFunctionalEvidence): boolean {
  const outputEvidence = kind === 'calculator'
    ? hasSmokeCalculatorOutput(before, after, calculatorInputsChanged)
    : hasSmokeOutput(before, after);
  return downloaded || changedUnitOutput || outputEvidence || (kind !== 'calculator' && outputChanged);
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
