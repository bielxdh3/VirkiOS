export interface WebSocketClientOptions {
  url?: string;
  token?: string;
  open?: () => void;
  close?: () => void;
  message?: (data: unknown) => void;
  error?: (error: unknown) => void;
}

const defaultUrl = 'ws://localhost:8080';
const defaultToken = '*';

// Keep any endpoint path and query parameters, while encoding the token as a query value.
export function buildWebSocketUrl({ url, token }: { url?: string; token?: string }) {
  let socketUrl: URL;
  try {
    socketUrl = new URL(url || defaultUrl);
  } catch {
    throw new Error('Invalid URL');
  }
  if (socketUrl.protocol !== 'ws:' && socketUrl.protocol !== 'wss:') {
    throw new Error("The URL's scheme must be either 'ws' or 'wss'");
  }
  socketUrl.pathname = socketUrl.pathname.replace(/\/{2,}$/, '/');
  socketUrl.searchParams.set('token', token || defaultToken);

  return socketUrl.toString();
}

/**
 * The native `onerror` handler receives a bare `Event`: the websocket spec deliberately withholds
 * the reason, so interpolating it would only ever log `[object Event]`.
 */
export function formatWebSocketError(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof Event !== 'undefined' && error instanceof Event) {
    return 'connection failed';
  }

  return String(error);
}

/**
 * Opens a websocket and wires the handlers to it. The constructor is injectable so that tests can
 * drive the socket without a server; the browser passes its own global.
 */
export function createWebSocketClient(
  { url, token, open, close, message, error }: WebSocketClientOptions,
  WebSocketImpl: typeof WebSocket = WebSocket,
) {
  const socket = new WebSocketImpl(buildWebSocketUrl({ url, token }));

  socket.onopen = () => open?.();
  socket.onclose = () => close?.();
  socket.onmessage = (event) => message?.(event.data);
  socket.onerror = (event) => {
    // an errored socket never recovers, so close it rather than leaving it half open
    // and do not report a follow-up close event for a connection that already failed
    socket.onclose = null;
    error?.(event);
    socket.close();
  };

  return socket;
}
