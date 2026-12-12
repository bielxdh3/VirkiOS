import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const en = parse(readFileSync(new URL('../../../locales/en.yml', import.meta.url), 'utf8'));
const pt = parse(readFileSync(new URL('../../../locales/pt.yml', import.meta.url), 'utf8'));

describe('url-redirection-checker labels', () => {
  it.each([
    { locale: 'pt', messages: pt, yes: 'Sim', no: 'Não' },
    { locale: 'en', messages: en, yes: 'Yes', no: 'No' },
  ])('uses HTTP method and redirect labels in $locale', ({ messages, yes, no }) => {
    const redirectLabels = messages.tools['url-redirection-checker'].texts;
    const httpsLabels = messages.tools['https-tester'].texts;

    expect(redirectLabels['label-get']).toBe('GET');
    expect(redirectLabels['label-head']).toBe('HEAD');
    expect(redirectLabels['label-yes']).toBe(yes);
    expect(redirectLabels['label-no']).toBe(no);
    expect(httpsLabels['label-yes']).toBe(yes);
    expect(httpsLabels['label-no']).toBe(no);
  });
});
