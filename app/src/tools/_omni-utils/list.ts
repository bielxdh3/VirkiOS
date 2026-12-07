// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: formatNumber from src/utils/number.ts.
// listResult is the Virki's own: what the list tools share around the copied services.
import type { VkInput } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';
import { replaceSpecialCharacters } from './special-chars';

export { formatNumber, listResult };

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
 * a result too big to build is `too-big` and anything else the service throws is `failure`. `compute` gets the split
 * separator ready to use: when it is a symbol, a typed `\n` or `\t` means a line break or a tab. The pasted text is
 * never converted.
 */
function listResult(
  input: VkInput,
  split: { type: unknown; separator: unknown },
  compute: (text: string, splitSeparator: string) => string,
  failure = 'falha',
): VkItemResult {
  const { id, text = '' } = input;
  if (!text.trim()) {
    return { id, status: 'ok', text: '' };
  }
  let code = 'bad-regex';
  try {
    let separator = String(split.separator);
    if (split.type === 'regex') {
      RegExp(separator);
    }
    else {
      separator = replaceSpecialCharacters(separator);
    }
    code = failure;
    return { id, status: 'ok', text: compute(text, separator) };
  }
  catch (error) {
    if (error instanceof RangeError) {
      code = 'too-big';
    }
    return { id, status: 'error', error: { code, details: error instanceof Error ? error.message : String(error) } };
  }
}
