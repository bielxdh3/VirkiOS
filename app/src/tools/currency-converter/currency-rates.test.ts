import { describe, expect, it, vi } from 'vitest';
import {
  convertWithRates,
  currencyApiUrlForDate,
  currencyRatesUrl,
  defaultCurrencyApiUrl,
  fetchCurrencyRates,
} from './currency-rates';

describe('currency-rates', () => {
  it('builds the jsDelivr URL by default, pinned to a dated release instead of @latest', () => {
    expect(currencyRatesUrl(defaultCurrencyApiUrl(new Date('2026-12-09T03:00:00Z')), ' EUR ')).to.equal(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2026-12-08/v1/currencies/eur.json',
    );
  });

  it('builds mirror URLs with or without a trailing slash', () => {
    expect(currencyRatesUrl('https://intranet.example/currency-api/', 'usd')).to.equal(
      'https://intranet.example/currency-api/v1/currencies/usd.json',
    );
    expect(currencyRatesUrl('https://intranet.example/currency-api', 'usd')).to.equal(
      'https://intranet.example/currency-api/v1/currencies/usd.json',
    );
  });

  it('fetches the rates of the base currency and converts with them', async () => {
    const fetchFn = vi.fn<(url: string) => Promise<Response>>(
      async () => new Response(JSON.stringify({ date: '2026-10-04', eur: { usd: 1.1, sek: 11.5 } })),
    );

    const rates = await fetchCurrencyRates('https://intranet.example/currency-api/', 'EUR', fetchFn);

    expect(fetchFn).toHaveBeenCalledWith('https://intranet.example/currency-api/v1/currencies/eur.json');
    expect(convertWithRates(rates, 2, 'USD')).to.equal(2.2);
    expect(convertWithRates(rates, 2, 'xyz')).toBeNaN();
  });
});

describe('defaultCurrencyApiUrl', () => {
  it('never uses the moving @latest tag', () => {
    expect(defaultCurrencyApiUrl()).not.toContain('@latest');
    expect(defaultCurrencyApiUrl()).toMatch(/currency-api@\d{4}-\d{2}-\d{2}\/$/);
  });

  it('pins to the previous UTC day, which is always already published', () => {
    expect(defaultCurrencyApiUrl(new Date('2026-01-01T00:30:00Z'))).toBe(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2025-12-31/',
    );
    expect(defaultCurrencyApiUrl(new Date('2026-03-01T23:59:59Z'))).toBe(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2026-02-28/',
    );
  });
});

describe('currencyApiUrlForDate', () => {
  it('uses the selected local calendar day as the immutable jsDelivr package version', () => {
    expect(currencyApiUrlForDate(new Date(2026, 11, 10))).toBe(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@2026-12-10/',
    );
  });
});
