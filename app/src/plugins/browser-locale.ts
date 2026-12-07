// Picks the language a first-time visitor sees, before they choose one themselves.
// Rule: Portuguese when the browser asks for it or the visitor is in Brazil; English otherwise.

const PORTUGUESE = 'pt';
const ENGLISH = 'en';

// IANA time zones used in Brazil.
const BRAZIL_TIME_ZONES = new Set([
  'America/Araguaina',
  'America/Bahia',
  'America/Belem',
  'America/Boa_Vista',
  'America/Campo_Grande',
  'America/Cuiaba',
  'America/Eirunepe',
  'America/Fortaleza',
  'America/Maceio',
  'America/Manaus',
  'America/Noronha',
  'America/Porto_Velho',
  'America/Recife',
  'America/Rio_Branco',
  'America/Santarem',
  'America/Sao_Paulo',
]);

export function detectInitialLocale({
  languages = [],
  timeZone,
  available,
}: {
  languages?: readonly string[];
  timeZone?: string;
  available: readonly string[];
}): string {
  if (!available.includes(PORTUGUESE)) {
    return ENGLISH;
  }
  const asksForPortuguese = languages.some((language) => language.toLowerCase().split('-')[0] === PORTUGUESE);
  const isInBrazil = timeZone !== undefined && BRAZIL_TIME_ZONES.has(timeZone);
  return asksForPortuguese || isInBrazil ? PORTUGUESE : ENGLISH;
}

// Language picker order: Portuguese, English, then the rest as given.
export function orderLocales(locales: readonly string[]): string[] {
  const first = [PORTUGUESE, ENGLISH].filter((locale) => locales.includes(locale));
  return [...first, ...locales.filter((locale) => !first.includes(locale))];
}

export function browserSignals(): { languages: readonly string[]; timeZone?: string } {
  if (typeof navigator === 'undefined') {
    return { languages: [] };
  }
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  catch {
    timeZone = undefined;
  }
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language].filter(Boolean);
  return { languages, timeZone };
}
