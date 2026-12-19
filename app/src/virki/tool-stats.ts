export interface PrivacySignals {
  navigatorDoNotTrack?: string | null;
  windowDoNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}

interface ToolPath {
  path: string;
}

export const MOST_USED_LIMIT = 8;

const curatedFallbackPaths = [
  '/pdf/merge-pdf',
  '/pdf/compress-pdf',
  '/percentage-calculator',
  '/pdf/pdf-to-markdown',
  '/date-duration-calculator',
  '/currency-converter',
  '/lorem-ipsum-generator',
  '/image-compress',
  '/image-resizer',
  '/passphrase-generator',
  '/pdf/split-pdf',
  '/pdf/pdf-to-epub',
  '/pdf-extract',
  '/audio-converter',
  '/video-to-gif',
];

function currentPrivacySignals(): PrivacySignals {
  const nav = typeof navigator === 'undefined'
    ? undefined
    : navigator as Navigator & { doNotTrack?: string | null; globalPrivacyControl?: boolean };
  const win = typeof window === 'undefined'
    ? undefined
    : window as Window & { doNotTrack?: string | null };
  return {
    navigatorDoNotTrack: nav?.doNotTrack,
    windowDoNotTrack: win?.doNotTrack,
    globalPrivacyControl: nav?.globalPrivacyControl,
  };
}

export function hasAnalyticsOptOut(signals: PrivacySignals = currentPrivacySignals()): boolean {
  const doNotTrackValues = [signals.navigatorDoNotTrack, signals.windowDoNotTrack];
  return signals.globalPrivacyControl === true || doNotTrackValues.some((value) => {
    const normalized = String(value ?? '').trim().toLowerCase();
    return normalized === '1' || normalized === 'yes' || normalized === 'true';
  });
}

function resolvePath(id: string, tools: ToolPath[]): string | undefined {
  const normalizedId = id.trim().replace(/\/+$/, '');
  if (!normalizedId) {
    return undefined;
  }
  const withoutLeadingSlash = normalizedId.replace(/^\/+/, '');
  const exact = tools.find((tool) => tool.path.replace(/\/+$/, '') === normalizedId
    || tool.path.replace(/^\/+/, '').replace(/\/+$/, '') === withoutLeadingSlash);
  if (exact) {
    return exact.path;
  }

  const suffixMatches = tools.filter((tool) => tool.path.split('/').filter(Boolean).at(-1) === withoutLeadingSlash);
  return suffixMatches.length === 1 ? suffixMatches[0].path : undefined;
}

function fallbackPaths(tools: ToolPath[], limit: number): string[] {
  const curated = curatedFallbackPaths
    .map((path) => resolvePath(path, tools))
    .filter((path): path is string => Boolean(path));
  return [...new Set(curated)].slice(0, limit);
}

function topToolIds(body: unknown): string[] {
  if (Array.isArray(body)) {
    return body.map(readToolId).filter((id): id is string => Boolean(id));
  }
  if (typeof body !== 'object' || body === null) {
    return [];
  }

  const record = body as Record<string, unknown>;
  const rows = [record.tools, record.top, record.items, record.results].find(Array.isArray);
  return Array.isArray(rows) ? rows.map(readToolId).filter((id): id is string => Boolean(id)) : [];
}

function readToolId(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const row = value as Record<string, unknown>;
  for (const key of ['toolId', 'tool_id', 'id', 'path']) {
    if (typeof row[key] === 'string') {
      return row[key] as string;
    }
  }
}

export async function fetchMostUsedToolPaths(
  tools: ToolPath[],
  fetcher: typeof fetch = fetch,
  signals: PrivacySignals = currentPrivacySignals(),
  limit = MOST_USED_LIMIT,
): Promise<string[]> {
  const fallback = fallbackPaths(tools, limit);
  if (hasAnalyticsOptOut(signals)) {
    return fallback;
  }

  try {
    const response = await fetcher(`/api/v1/stats/top?limit=${limit}`, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { accept: 'application/json' },
    });
    if (!response.ok) {
      return fallback;
    }

    const paths = topToolIds(await response.json())
      .map((id) => resolvePath(id, tools))
      .filter((path): path is string => Boolean(path));
    const rankedPaths = [...new Set(paths)];
    return [...rankedPaths, ...fallback.filter((path) => !rankedPaths.includes(path))].slice(0, limit);
  }
  catch {
    return fallback;
  }
}

export async function reportToolOpen(
  toolId: string,
  fetcher: typeof fetch = fetch,
  signals: PrivacySignals = currentPrivacySignals(),
): Promise<void> {
  if (hasAnalyticsOptOut(signals)) {
    return;
  }

  try {
    await fetcher('/api/v1/stats/tool-open', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ toolId }),
    });
  }
  catch {
    // Usage stats are optional and must not delay or break navigation.
  }
}
