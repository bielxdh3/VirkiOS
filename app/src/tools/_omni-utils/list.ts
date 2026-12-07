// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: replaceSpecialCharacters from src/utils/string.ts and formatNumber from src/utils/number.ts.
// listResult is the Virki's own: what the list tools share around the copied services.
import type { VkInput } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';

export { replaceSpecialCharacters, formatNumber, listResult };

function replaceSpecialCharacters(str: string) {
  return str
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\r/g, '\r')
    .replace(/\\b/g, '\b')
    .replace(/\\f/g, '\f')
    .replace(/\\v/g, '\v');
}

function formatNumber(num: number | string, fallback: number = 0): number {
  if (!num) {
    return fallback;
  }
  const result: number = Number(num);
  if (!result) {
    return fallback;
  }
  return result >= 0 ? result : fallback;
}

/**
 * Runs a list service on the typed text: blank text gives a blank result, a broken regular expression is `bad-regex`,
 * anything else the service throws is `failure`. As in the original result box, a typed `\n` or `\t` comes out as a
 * line break or a tab.
 */
function listResult(
  input: VkInput,
  split: { type: unknown; separator: unknown },
  compute: (text: string) => string,
  failure = 'falha',
): VkItemResult {
  const { id, text = '' } = input;
  if (!text.trim()) {
    return { id, status: 'ok', text: '' };
  }
  let code = 'bad-regex';
  try {
    if (split.type === 'regex') {
      RegExp(String(split.separator));
    }
    code = failure;
    return { id, status: 'ok', text: replaceSpecialCharacters(compute(text)) };
  }
  catch (error) {
    return { id, status: 'error', error: { code, details: error instanceof Error ? error.message : String(error) } };
  }
}
