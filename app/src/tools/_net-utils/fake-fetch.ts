import type { FetchLike } from './net';

/** A fetch for tests: the first route whose key is contained in the URL answers; no route is a network failure. */
export function fakeFetch(routes: Record<string, unknown | ((url: string) => Response)>, calls: string[] = []): FetchLike {
  return async (url) => {
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) {
      throw new TypeError('Failed to fetch');
    }
    const route = routes[key];
    if (typeof route === 'function') {
      return (route as (u: string) => Response)(url);
    }
    return new Response(typeof route === 'string' ? route : JSON.stringify(route), { status: 200 });
  };
}

export const dohBody = (status: number, data: string[], type = 1) => ({
  Status: status,
  AD: false,
  Answer: data.map((d) => ({ name: 'example.com.', type, TTL: 300, data: d })),
});
