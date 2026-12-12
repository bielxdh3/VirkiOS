import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const en = parse(readFileSync(new URL('../../../locales/en.yml', import.meta.url), 'utf8'));
const pt = parse(readFileSync(new URL('../../../locales/pt.yml', import.meta.url), 'utf8'));

function flatten(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') {
    return [[path, value]];
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => flatten(child, `${path}.${key}`));
  }
  return [];
}

// Portuguese texts written for the server-backed tools.
const serverToolTexts = [
  ['tools.server-api.errors', pt.tools['server-api'].errors],
  ['tools.multi-link-downloader.externalAccess', pt.tools['multi-link-downloader'].externalAccess],
  ['tools.short-urls-expander.externalAccess', pt.tools['short-urls-expander'].externalAccess],
  ['tools.short-urls-expander.texts.blocked', pt.tools['short-urls-expander'].texts.blocked],
  ['tools.short-urls-expander.texts.https-fallback', pt.tools['short-urls-expander'].texts['https-fallback']],
  ['tools.tcp-udp-port-tester.description', pt.tools['tcp-udp-port-tester'].description],
  ['tools.tcp-udp-port-tester.externalAccess', pt.tools['tcp-udp-port-tester'].externalAccess],
  ['tools.tcp-udp-port-tester.texts.public-only', pt.tools['tcp-udp-port-tester'].texts['public-only']],
  ['tools.https-tester.externalAccess', pt.tools['https-tester'].externalAccess],
  ['tools.ping.externalAccess', pt.tools.ping.externalAccess],
  ['tools.ping.texts.too-many-targets', pt.tools.ping.texts['too-many-targets']],
  ['tools.url-redirection-checker.externalAccess', pt.tools['url-redirection-checker'].externalAccess],
].flatMap(([path, value]) => flatten(value, path as string));

// Words that are only correct Portuguese with their accents.
const UNACCENTED = /\b(nao|sao|ate|possivel|publica|publicas|publico|publicos|endereco|enderecos|requisicao|requisicoes|solicitacao|solicitacoes|valida|valido|invalida|invalido|conexao|conexoes|execucao)\b/i;

describe('server tool locale texts', () => {
  it('has the server tool texts to check', () => {
    expect(serverToolTexts.length).toBeGreaterThan(15);
  });

  it.each(serverToolTexts)('writes %s with Portuguese accents', (_path, text) => {
    expect(text).not.toMatch(UNACCENTED);
  });

  it('says that a blocked short URL is not public', () => {
    expect(pt.tools['short-urls-expander'].texts.blocked).toBe('Bloqueado: o destino não é público');
  });

  it.each([
    { locale: 'pt', messages: pt },
    { locale: 'en', messages: en },
  ])('names both HTTP methods, GET first as the default, in the $locale redirect checker access text', ({ messages }) => {
    const text: string = messages.tools['url-redirection-checker'].externalAccess;

    expect(text).toMatch(/\bGET\b/);
    expect(text).toMatch(/\bHEAD\b/);
    expect(text.indexOf('GET')).toBeLessThan(text.indexOf('HEAD'));
  });
});
