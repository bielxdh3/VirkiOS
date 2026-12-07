import type { VkToolConfig } from '@/virki/kit/define-vk-tool';

/**
 * `run` of a text tool. Blank text gives an empty result without calling the logic (which fails on short text);
 * a failure comes back with the code whose texts say what happened and what to do.
 */
export function textRun(
  compute: (text: string, opts: Record<string, unknown>) => string,
  errorCode: (error: Error) => string = () => 'falha',
): VkToolConfig['run'] {
  return async (input, opts) => {
    const text = input.text ?? '';
    if (!text.trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      return { id: input.id, status: 'ok', text: compute(text, opts) };
    }
    catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error));
      return { id: input.id, status: 'error', error: { code: errorCode(failure), details: failure.message } };
    }
  };
}
