// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/email-extractor/service.ts

const EMAIL_REGEX = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

export function extractEmails(input: string, unique: boolean): string {
  if (!input) {
    return '';
  }

  const matches = input.match(EMAIL_REGEX);
  if (!matches) {
    return '';
  }

  if (unique) {
    return [...new Set(matches)].join('\n');
  }

  return matches.join('\n');
}
