// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { explainError } from './explain-error';

const t = (key: string) => `T:${key}`;
const te = (key: string) => key === 'tools.x.errors.quebrado.what';

describe('explainError', () => {
  it('uses the tool texts for a known code and keeps the technical details', () => {
    expect(explainError(t, te, 'x', { code: 'quebrado', details: 'xref' })).toEqual({
      what: 'T:tools.x.errors.quebrado.what',
      todo: 'T:tools.x.errors.quebrado.todo',
      details: 'xref',
    });
  });

  it('falls back to the general texts, and the code is the details when none are given', () => {
    expect(explainError(t, te, 'x', { code: 'outro' })).toEqual({ what: 'T:vkParts.error.what', todo: 'T:vkParts.error.todo', details: 'outro' });
    expect(explainError(t, te, 'x', undefined).details).toBe('falha');
  });
});
