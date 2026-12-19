export const smokeOutputGroupSelector = '.n-input';
export const smokeOutputCopyButtonSelector = 'button[aria-label*="copy" i], button[title*="copy" i]';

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

function hasSnapshotOutput(snapshot: string): boolean {
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (Array.isArray(parsed)) return parsed.some(hasVisibleValue);
    if (!parsed || typeof parsed !== 'object') return hasVisibleValue(parsed);

    const result = parsed as { text?: unknown; values?: unknown };
    return hasVisibleValue(result.text) || (Array.isArray(result.values) && result.values.some(hasVisibleValue));
  } catch {
    return snapshot.trim().length > 0;
  }
}

export function hasSmokeOutput(before: string, after: string, allowUnchangedOutput = false): boolean {
  return hasSnapshotOutput(after) && (before !== after || allowUnchangedOutput);
}
