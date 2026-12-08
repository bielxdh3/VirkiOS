import { useI18n } from 'vue-i18n';
import type { VkItemResult } from '../kit/job-runner';

export { explainError, useExplain };
export type { Explanation };

interface Explanation {
  /** Short label for the file row, only for errors that are not about the file (`errors.<code>.tag`). */
  tag?: string;
  what: string;
  todo: string;
  /** Technical text for "Copiar detalhes técnicos". */
  details: string;
}

/**
 * Turns an error of a tool into plain words: the tool's own `errors.<code>.what|todo` when it has them, else the
 * general texts. The one place where this mapping lives, for every template.
 */
function explainError(t: (key: string) => string, te: (key: string) => boolean, toolId: string, error: { code?: string; details?: unknown } | undefined): Explanation {
  const code = error?.code ?? 'falha';
  const known = te(`tools.${toolId}.errors.${code}.what`);
  return {
    tag: te(`tools.${toolId}.errors.${code}.tag`) ? t(`tools.${toolId}.errors.${code}.tag`) : undefined,
    what: known ? t(`tools.${toolId}.errors.${code}.what`) : t('vkParts.error.what'),
    todo: known ? t(`tools.${toolId}.errors.${code}.todo`) : t('vkParts.error.todo'),
    details: error?.details === undefined ? code : String(error.details),
  };
}

/** `explain(result)` is the explanation of a failed result, or null for anything else. */
function useExplain(toolId: string) {
  const { t, te } = useI18n();
  return (result: VkItemResult | null | undefined): Explanation | null => (result?.status === 'error' ? explainError(t, te, toolId, result.error) : null);
}
