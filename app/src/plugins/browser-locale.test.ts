import { describe, expect, it } from 'vitest';
import { detectInitialLocale, orderLocales } from './browser-locale';

const available = ['ar', 'de', 'en', 'es', 'pt', 'zh'];

describe('detectInitialLocale', () => {
  it('picks Portuguese when any browser language is Portuguese', () => {
    expect(detectInitialLocale({ languages: ['pt-BR', 'en-US'], available })).toBe('pt');
    expect(detectInitialLocale({ languages: ['en-US', 'pt'], available })).toBe('pt');
    expect(detectInitialLocale({ languages: ['PT-pt'], available })).toBe('pt');
  });

  it('picks Portuguese when the time zone is in Brazil, even with an English browser', () => {
    expect(detectInitialLocale({ languages: ['en-US'], timeZone: 'America/Sao_Paulo', available })).toBe('pt');
    expect(detectInitialLocale({ languages: ['en-US'], timeZone: 'America/Manaus', available })).toBe('pt');
    expect(detectInitialLocale({ languages: ['en-US'], timeZone: 'America/Noronha', available })).toBe('pt');
  });

  it('falls back to English when nothing points to Portuguese', () => {
    expect(detectInitialLocale({ languages: ['es-ES', 'de'], timeZone: 'Europe/Madrid', available })).toBe('en');
    expect(detectInitialLocale({ languages: [], available })).toBe('en');
    expect(detectInitialLocale({ available })).toBe('en');
  });

  it('does not treat a non-Brazilian American time zone as Brazil', () => {
    expect(detectInitialLocale({ languages: ['en-US'], timeZone: 'America/New_York', available })).toBe('en');
    expect(detectInitialLocale({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires', available })).toBe('en');
  });

  it('falls back to English when Portuguese is not offered', () => {
    expect(detectInitialLocale({ languages: ['pt-BR'], available: ['en', 'de'] })).toBe('en');
  });
});

describe('orderLocales', () => {
  it('lists Portuguese first and English second, the rest after in their order', () => {
    expect(orderLocales(['ar', 'de', 'en', 'pt', 'zh'])).toEqual(['pt', 'en', 'ar', 'de', 'zh']);
  });

  it('keeps working when Portuguese is not offered', () => {
    expect(orderLocales(['de', 'en'])).toEqual(['en', 'de']);
  });
});
