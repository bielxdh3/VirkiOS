import { appBaseUrl } from '@/utils/base-url';

/** What the page knows about the visitor's Virki sign-in. Never carries identity: only whether someone is signed in. */
export type SessionState = 'checking' | 'signedIn' | 'anonymous' | 'unavailable';

/**
 * Asks the sign-in service (same origin, /auth/session). Any failure, including the service being off or down (503),
 * is "unavailable": a locked tool stays locked, it never opens because the check could not be made.
 */
export async function fetchSessionState(fetchFn: typeof fetch = fetch, base: string = appBaseUrl): Promise<SessionState> {
  try {
    const response = await fetchFn(`${base}auth/session`, { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) {
      return 'unavailable';
    }
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null && (body as { signedIn?: unknown }).signedIn === true ? 'signedIn' : 'anonymous';
  } catch {
    return 'unavailable';
  }
}

export function useVirkiSession() {
  const state = ref<SessionState>('checking');
  async function refresh() {
    state.value = 'checking';
    state.value = await fetchSessionState();
  }
  return { state, refresh };
}
