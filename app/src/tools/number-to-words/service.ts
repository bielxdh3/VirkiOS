// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/number-to-words/service.ts

// Change from the original: the language is a parameter (the Virki keeps it in its own i18n, not in localStorage 'lang').
import { toWords } from 'to-words';

export type NumberToWordsOptions = {
  uppercase: boolean;
  useAnd: boolean;
};

const LANG_MAP: Record<string, string> = {
  en: 'en-US',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  pt: 'pt-BR',
  ja: 'ja-JP',
  hi: 'hi-IN',
  nl: 'nl-NL',
  ru: 'ru-RU',
  zh: 'zh-CN',
};

/**
 * Converts each line of the input into words using the `to-words` package.
 * Empty lines are preserved so the output line count matches the input.
 */
export function numberToWords(
  input: string,
  options: NumberToWordsOptions,
  lang = 'en',
): string {
  if (!input) {
    return '';
  }

  const localeCode = LANG_MAP[lang] || 'en-US';

  return input
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed === '') {
        return '';
      }

      try {
        let result = toWords(trimmed, {
          localeCode,
          useAnd: options.useAnd,
        });
        if (options.uppercase) {
          result = result.toUpperCase();
        }
        return result;
      }
      catch {
        return '';
      }
    })
    .join('\n');
}
