import { describe, expect, it } from 'vitest';
import { parseCountries } from '../_net-utils/globalping';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { classify } from '../censorship-check/service';
import { formatProbes, measureFrom } from './service';

describe('parseCountries', () => {
  it('reads codes in any case and drops junk and repeats', () => expect(parseCountries('br, US;de  br x1 usa')).toEqual(['BR', 'US', 'DE']));
  it('caps at 30', () => expect(parseCountries(Array.from({ length: 40 }, (_, i) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`).join(','))).toHaveLength(30));
});

describe('measureFrom', () => {
  it('creates a ping measurement, polls it and shows each probe', async () => {
    const calls: { url: string; body?: string }[] = [];
    let polls = 0;
    const fetchFn: Parameters<typeof measureFrom>[3] extends infer O ? NonNullable<O extends { fetchFn?: infer F } ? F : never> : never = async (url, init) => {
      calls.push({ url, body: init?.body as string | undefined });
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ id: 'abc' }), { status: 202 });
      }
      polls++;
      return new Response(JSON.stringify({ status: polls < 2 ? 'in-progress' : 'finished', results: [{ probe: { country: 'BR', city: 'Sao Paulo', network: 'Net', asn: 1 }, result: { status: 'finished', rawOutput: 'PING ok\n3 packets' } }] }));
    };
    const { target, probes } = await measureFrom('ping', 'https://Example.com/x', ['BR'], { fetchFn, pollMs: 1 });
    expect(JSON.parse(calls[0].body!)).toMatchObject({ type: 'ping', target: 'example.com', locations: [{ country: 'BR' }] });
    expect(polls).toBe(2);
    expect(formatProbes(target, probes)).toContain('== Sao Paulo, Brazil (Net, AS1) [finished]\nPING ok');
  });

  it('explains the rate limit', async () => {
    await expect(measureFrom('ping', 'example.com', ['BR'], { fetchFn: fakeFetch({ globalping: () => new Response('', { status: 429 }) }) })).rejects.toMatchObject({ code: 'upstream-error' });
  });

  it('refuses a target that is not a host', async () => {
    await expect(measureFrom('ping', 'a b', ['BR'], { fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'invalid-input' });
  });
});

describe('censorship classify', () => {
  it('tells apart an answer, an HTTP error and silence', () => {
    expect(classify('finished', 200)).toBe('reachable');
    expect(classify('finished', 403)).toBe('error-status');
    expect(classify('failed')).toBe('unreachable');
    expect(classify('finished', undefined)).toBe('unreachable');
  });
});
