/** Shared helpers of the network lookup tools (issue 56): timeouts, error codes and a net tool wrapper. */
import type { Tool } from '../tools.types';
import { translate as t } from '@/plugins/i18n.plugin';
import { defineVkTool, type VkToolConfig } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';

export { NetError, isIsolated, fetchTimeout, fetchJson, errorResult, defineNetTool, isIPv4, isIPv6, isIP, isDomain, NET_ERRORS };
export type { FetchLike, NetErrorCode };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
type NetErrorCode = 'invalid-input' | 'network' | 'timeout' | 'upstream-error' | 'no-result';

/** Error codes every network tool declares (each needs `errors.<code>.what` and `.todo` texts). */
const NET_ERRORS: NetErrorCode[] = ['invalid-input', 'network', 'timeout', 'upstream-error', 'no-result'];

class NetError extends Error {
  constructor(public code: NetErrorCode, message: string = code) {
    super(message);
    this.name = 'NetError';
  }
}

interface TimedInit extends RequestInit {
  timeoutMs?: number;
  fetchFn?: FetchLike;
}

/** One request that gives up after `timeoutMs` (or when the caller's signal aborts). Failures become a `NetError`. */
async function fetchTimeout(url: string, { timeoutMs = 8000, fetchFn, signal, ...init }: TimedInit = {}): Promise<Response> {
  const timer = new AbortController();
  const handle = setTimeout(() => timer.abort(), timeoutMs);
  const joined = signal ? AbortSignal.any([signal, timer.signal]) : timer.signal;
  try {
    return await (fetchFn ?? globalThis.fetch.bind(globalThis))(url, { ...init, signal: joined });
  }
  catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    if (timer.signal.aborted) {
      throw new NetError('timeout', `Timed out after ${timeoutMs} ms: ${url}`);
    }
    throw new NetError('network', error instanceof Error ? error.message : String(error));
  }
  finally {
    clearTimeout(handle);
  }
}

/** GET and parse JSON. A non-2xx answer is an `upstream-error`; an answer that is not JSON too. */
async function fetchJson<T = unknown>(url: string, init: TimedInit = {}): Promise<T> {
  const response = await fetchTimeout(url, init);
  if (!response.ok) {
    throw new NetError('upstream-error', `HTTP ${response.status} from ${url}`);
  }
  try {
    return (await response.json()) as T;
  }
  catch {
    throw new NetError('upstream-error', `Not JSON: ${url}`);
  }
}

/** A failed run as the template wants it. An aborted run is not an error: it gives an empty result. */
function errorResult(id: string, error: unknown, signal?: AbortSignal): VkItemResult {
  if (signal?.aborted) {
    return { id, status: 'ok', text: '' };
  }
  if (error instanceof NetError) {
    return { id, status: 'error', error: { code: error.code, details: error.message } };
  }
  return { id, status: 'error', error: { code: 'network', details: error instanceof Error ? error.message : String(error) } };
}

/**
 * Registers a Virki tool that calls a third-party site from the browser. The page header then says the visitor's IP
 * reaches that site (route meta `externAccessDescription`, read by the privacy badge) instead of "processed on your device".
 */
function defineNetTool(config: VkToolConfig): Tool {
  const tool = defineVkTool({ ...config, errors: [...new Set([...NET_ERRORS, ...(config.errors ?? [])])] });
  return { ...tool, externAccessDescription: t(`tools.${config.id}.externalAccess`), requiresInternet: true };
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

function isIPv4(value: string): boolean {
  return IPV4.test(value);
}

function isIPv6(value: string): boolean {
  if (!/^[0-9a-f:.]+$/i.test(value) || !value.includes(':')) {
    return false;
  }
  try {
    return new URL(`http://[${value}]/`).hostname !== '';
  }
  catch {
    return false;
  }
}

function isIP(value: string): boolean {
  return isIPv4(value) || isIPv6(value);
}

/** A host name with at least one dot and valid labels (an IP is not a domain here). */
function isDomain(value: string): boolean {
  if (value.length > 253 || isIP(value)) {
    return false;
  }
  return /^(?=.{1,253}$)(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/i.test(value);
}

export { normalizeHost };

/**
 * What a person pastes (a URL, `www.Example.com/path`, `example.com.`) as a plain lower-case host name. Internationalised
 * names come out as punycode. Returns null when nothing usable is left.
 */
function normalizeHost(input: string): string | null {
  let text = input.trim();
  if (!text) {
    return null;
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    // A bare IPv6 address has to be written in brackets to be read as a URL host.
    text = `http://${(text.match(/:/g) ?? []).length >= 2 && !text.startsWith('[') ? `[${text}]` : text}`;
  }
  try {
    const host = new URL(text).hostname.replace(/\.$/, '').toLowerCase();
    return host.startsWith('[') ? host.slice(1, -1) : host || null;
  }
  catch {
    return null;
  }
}

/**
 * The portal is cross-origin isolated (COEP require-corp, for WASM threads). In that mode the browser drops the answer of a
 * `no-cors` request to any site that does not send `Cross-Origin-Resource-Policy`, so a reachable site looks unreachable.
 * Tests that rely on `no-cors` requests (adblock, connectivity) cannot give true results there.
 */
function isIsolated(): boolean {
  return (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true;
}
