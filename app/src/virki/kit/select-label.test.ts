import { describe, expect, it } from 'vitest';
import { renderSecondaryLabel } from './select-label';

describe('renderSecondaryLabel', () => {
  it('renders label and secondary text', () => {
    const node = renderSecondaryLabel({ label: 'Forte', secondary: 'menor arquivo' }) as { children: { children: string }[] };
    expect(node.children.map((c) => c?.children)).toEqual(['Forte', 'menor arquivo']);
  });

  it('omits the secondary text when absent', () => {
    const node = renderSecondaryLabel({ label: 'Leve' }) as { children: unknown[] };
    expect(node.children[1]).toBeNull();
  });
});
