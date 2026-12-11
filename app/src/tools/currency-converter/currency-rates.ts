// Exchange rates from https://github.com/fawazahmed0/exchange-api, read the way currency-exchanger-js did, but from a
// configurable base URL so an intranet mirror of the package's file layout can be used instead of jsDelivr.

const CURRENCY_API_PACKAGE_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api';
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Root of the @fawazahmed0/currency-api package; it serves `v1/currencies/<code>.json`. The package is a daily data
 * feed whose release tags are dates, so a fixed tag would freeze the rates forever. Instead of the moving `@latest`
 * tag, pin to the previous UTC day's release: it is always already published, and the URL is immutable once fetched.
 */
export function defaultCurrencyApiUrl(now: Date = new Date()) {
  const day = new Date(now.getTime() - ONE_DAY_MS).toISOString().slice(0, 10);
  return `${CURRENCY_API_PACKAGE_URL}@${day}/`;
}

/** URL for one selected local calendar date. Daily package versions are immutable once published. */
export function currencyApiUrlForDate(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${CURRENCY_API_PACKAGE_URL}@${year}-${month}-${day}/`;
}

/** Local date picker value for the previous UTC day, whose release is already published. */
export function defaultCurrencyApiDate(now: Date = new Date()) {
  const day = new Date(now.getTime() - ONE_DAY_MS).toISOString().slice(0, 10);
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

export function currencyRatesUrl(baseUrl: string, currency: string) {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}v1/currencies/${currency.trim().toLowerCase()}.json`;
}

/** Rates of one unit of `currency` in every other currency, keyed by lowercase currency code */
export async function fetchCurrencyRates(
  baseUrl: string,
  currency: string,
  fetchFn: (url: string) => Promise<Response> = fetch,
): Promise<Record<string, number>> {
  const response = await fetchFn(currencyRatesUrl(baseUrl, currency));
  const data = await response.json();
  return data[currency.trim().toLowerCase()];
}

/** `amount` of the base currency converted with `rates` (NaN when the target currency is unknown, like before) */
export function convertWithRates(rates: Record<string, number>, amount: number, toCurrency: string) {
  return amount * rates[toCurrency.trim().toLowerCase()];
}
