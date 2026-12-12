import { appBaseUrl } from '@/utils/base-url';

export class ServerApiError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = 'ServerApiError';
  }
}

const ERROR_KEYS: Record<string, string> = {
  DNS_LOOKUP_FAILED: 'host-not-found',
  DOWNLOAD_LIMIT: 'download-limit',
  INTERNAL_ERROR: 'network',
  INVALID_CONTENT_TYPE: 'invalid-input',
  INVALID_INPUT: 'invalid-input',
  INVALID_JSON: 'invalid-input',
  INVALID_REDIRECT: 'redirect-failed',
  INVALID_URL: 'invalid-url',
  NETWORK: 'network',
  NOT_FOUND: 'network',
  RATE_LIMITED: 'rate-limited',
  REDIRECT_LOOP: 'redirect-loop',
  REQUEST_TOO_LARGE: 'download-limit',
  SSRF_BLOCKED: 'blocked-address',
  TIMEOUT: 'timeout',
  TOO_MANY_REDIRECTS: 'too-many-redirects',
  UPSTREAM_ERROR: 'destination-unavailable',
};

interface ApiFailure {
  error?: { code?: string };
}

const unsafeFileNameCharacters = new RegExp('[\\\\/:*?"<>|]', 'g');

function fileNameFrom(response: Response): string | null {
  const header = response.headers.get('content-disposition') ?? '';
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plain = header.match(/filename="?([^";]+)"?/i)?.[1];
  let value = encoded ?? plain;
  if (!value) {
    return null;
  }
  if (encoded) {
    try {
      value = decodeURIComponent(encoded);
    } catch {
      return null;
    }
  }
  return value.replace(unsafeFileNameCharacters, '_').replace(/^\.+/, '').slice(0, 120) || null;
}

async function post(route: string, body: unknown): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${appBaseUrl}api/v1/${route}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    throw new ServerApiError('NETWORK');
  }

  if (!response.ok) {
    const failure = (await response.json().catch(() => null)) as ApiFailure | null;
    throw new ServerApiError(failure?.error?.code ?? 'NETWORK');
  }
  return response;
}

export async function postServerApi<T>(route: string, body: unknown): Promise<T> {
  const response = await post(route, body);
  try {
    return (await response.json()) as T;
  } catch {
    throw new ServerApiError('NETWORK');
  }
}

export async function postServerApiBlob(route: string, body: unknown): Promise<{ blob: Blob; fileName: string | null }> {
  const response = await post(route, body);
  return { blob: await response.blob(), fileName: fileNameFrom(response) };
}

export function serverApiErrorMessage(error: unknown, translate: (key: string) => string): string {
  const code = error instanceof ServerApiError ? error.code : 'NETWORK';
  const key = ERROR_KEYS[code] ?? 'network';
  return translate(`tools.server-api.errors.${key}`);
}
