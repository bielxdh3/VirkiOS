import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { type AddressInfo } from 'node:net';
import { type Duplex } from 'node:stream';
import { type Page, expect, test } from '@playwright/test';

const WEBSOCKET_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

interface ServerConnection {
  pathname: string;
  searchParams: URLSearchParams;
  messages: string[];
  isClosed: boolean;
  sendText: (value: string) => void;
  close: () => void;
}

interface ServerOptions {
  handshakeDelayMs?: number;
  onMessage?: (connection: ServerConnection, message: string) => void;
}

async function startWebSocketServer(options: ServerOptions = {}) {
  const connections: ServerConnection[] = [];
  const sockets = new Set<Duplex>();
  const server = createServer((_request, response) => {
    response.statusCode = 404;
    response.end();
  });

  const encodeFrame = (payload: Buffer, opcode: number) => {
    const header: number[] = [0x80 | opcode];
    if (payload.length < 126) {
      header.push(payload.length);
    } else if (payload.length < 65536) {
      header.push(126, (payload.length >> 8) & 0xff, payload.length & 0xff);
    } else {
      header.push(127);
      const length = Buffer.alloc(8);
      length.writeBigUInt64BE(BigInt(payload.length));
      header.push(...length);
    }
    return Buffer.concat([Buffer.from(header), payload]);
  };

  server.on('upgrade', (request, socket: Duplex, head: Buffer) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));

    const key = request.headers['sec-websocket-key'];
    if (typeof key !== 'string') {
      socket.destroy();
      return;
    }

    const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1');
    let isClosed = false;
    let closeFrameSent = false;

    const finish = () => {
      if (isClosed) {
        return;
      }
      isClosed = true;
      if (!socket.destroyed) {
        socket.end();
      }
    };

    const sendCloseFrame = () => {
      if (closeFrameSent || isClosed || socket.destroyed) {
        return;
      }
      closeFrameSent = true;
      socket.write(encodeFrame(Buffer.alloc(0), 8));
    };

    const connection: ServerConnection = {
      pathname: requestUrl.pathname,
      searchParams: requestUrl.searchParams,
      messages: [],
      get isClosed() {
        return isClosed;
      },
      sendText(value: string) {
        if (!isClosed && !socket.destroyed) {
          socket.write(encodeFrame(Buffer.from(value), 1));
        }
      },
      close: sendCloseFrame,
    };
    connections.push(connection);

    let buffer = Buffer.alloc(0);
    const processData = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const opcode = (buffer[0] ?? 0) & 0x0f;
        const masked = ((buffer[1] ?? 0) & 0x80) !== 0;
        let length = (buffer[1] ?? 0) & 0x7f;
        let offset = 2;
        if (length === 126) {
          if (buffer.length < 4) {
            return;
          }
          length = buffer.readUInt16BE(2);
          offset = 4;
        } else if (length === 127) {
          if (buffer.length < 10) {
            return;
          }
          length = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLength = masked ? 4 : 0;
        if (buffer.length < offset + maskLength + length) {
          return;
        }
        let payload = buffer.subarray(offset + maskLength, offset + maskLength + length);
        if (masked) {
          const mask = buffer.subarray(offset, offset + 4);
          const unmasked = Buffer.allocUnsafe(length);
          for (let index = 0; index < length; index++) {
            unmasked[index] = (payload[index] ?? 0) ^ (mask[index % 4] ?? 0);
          }
          payload = unmasked;
        }
        buffer = buffer.subarray(offset + maskLength + length);

        if (opcode === 1) {
          const text = payload.toString('utf8');
          connection.messages.push(text);
          options.onMessage?.(connection, text);
        } else if (opcode === 8) {
          sendCloseFrame();
          finish();
        } else if (opcode === 9 && !isClosed && !socket.destroyed) {
          socket.write(encodeFrame(payload, 10));
        }
      }
    };

    socket.on('data', processData);
    socket.on('close', finish);
    socket.on('error', finish);

    const commitHandshake = () => {
      if (isClosed || socket.destroyed) {
        return;
      }
      const accept = createHash('sha1').update(`${key}${WEBSOCKET_GUID}`).digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Connection: Upgrade\r\n'
        + `Sec-WebSocket-Accept: ${accept}\r\n`
        + '\r\n',
      );
      if (head.length > 0) {
        processData(head);
      }
    };

    if ((options.handshakeDelayMs ?? 0) > 0) {
      setTimeout(commitHandshake, options.handshakeDelayMs);
    } else {
      commitHandshake();
    }
  });

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;

  return {
    port,
    connections,
    async close() {
      for (const socket of sockets) {
        socket.destroy();
      }
      await new Promise<void>((resolve, reject) => {
        server.close(error => (error ? reject(error) : resolve()));
      });
    },
  };
}

async function getClosedPort() {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
  });
  return port;
}

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) });
const logs = (page: Page) => card(page, 'Logs').locator('li');
const connectButton = (page: Page) => page.getByRole('button', { name: 'Connect', exact: true });

test.describe('Tool - Websocket tester', () => {
  test('connects to a real server, encodes the token, sends and receives messages, and logs close', async ({ page }) => {
    const server = await startWebSocketServer({
      onMessage(connection, message) {
        connection.sendText(`echo:${message}`);
      },
    });
    try {
      await page.goto('/websocket-tester');
      await page.getByLabel('Url', { exact: true }).fill(`ws://127.0.0.1:${server.port}/chat?room=a%20b`);
      await page.getByLabel('Token', { exact: true }).fill('a b&c');
      await connectButton(page).click();

      await expect.poll(() => server.connections.length).toBe(1);
      const connection = server.connections[0]!;
      expect(connection.pathname).toBe('/chat');
      expect(connection.searchParams.get('room')).toBe('a b');
      expect(connection.searchParams.get('token')).toBe('a b&c');

      const logLines = logs(page);
      await expect(logLines).toHaveText(['WebSocket Connection opened']);
      await expect(card(page, 'Send')).toHaveCount(1);

      const message = 'hello "ws" & <42>';
      await page.getByLabel('Message', { exact: true }).fill(message);
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await expect.poll(() => connection.messages).toEqual([message]);
      await expect(logLines).toHaveText([
        'WebSocket Connection opened',
        `Sent: ${message}`,
        `Received: ${JSON.stringify(`echo:${message}`)}`,
      ]);

      connection.sendText('server push');
      await expect(logLines).toHaveText([
        'WebSocket Connection opened',
        `Sent: ${message}`,
        `Received: ${JSON.stringify(`echo:${message}`)}`,
        'Received: "server push"',
      ]);

      connection.close();
      await expect(logLines.last()).toHaveText('WebSocket Connection closed');
      await expect.poll(() => connection.isClosed).toBe(true);
      await expect(card(page, 'Send')).toHaveCount(0);
      await expect(connectButton(page)).toBeEnabled();
    } finally {
      await server.close();
    }
  });

  test('disables duplicate connects, uses the default token, and closes the socket on unmount', async ({ page }) => {
    const server = await startWebSocketServer({ handshakeDelayMs: 400 });
    try {
      await page.goto('/websocket-tester');
      await page.getByLabel('Url', { exact: true }).fill(`ws://127.0.0.1:${server.port}/socket?x=1`);
      await page.getByLabel('Token', { exact: true }).fill('');
      await connectButton(page).click();
      await expect(connectButton(page)).toBeDisabled();

      await connectButton(page).click({ force: true });
      await expect.poll(() => server.connections.length).toBe(1);
      const connection = server.connections[0]!;
      expect(connection.pathname).toBe('/socket');
      expect(connection.searchParams.get('x')).toBe('1');
      expect(connection.searchParams.get('token')).toBe('*');

      await expect(logs(page)).toHaveText(['WebSocket Connection opened']);
      await page.locator('.vk-rail a[href="/"]').click();
      await expect.poll(() => connection.isClosed).toBe(true);
    } finally {
      await server.close();
    }
  });

  test('shows clear errors for invalid urls, wrong schemes and unreachable servers, then recovers', async ({ page }) => {
    const server = await startWebSocketServer();
    const closedPort = await getClosedPort();
    try {
      await page.goto('/websocket-tester');
      const urlInput = page.getByLabel('Url', { exact: true });
      const logLines = logs(page);

      await urlInput.fill('not a url');
      await connectButton(page).click();
      await expect(logLines.last()).toContainText('Invalid URL');
      await expect(card(page, 'Send')).toHaveCount(0);
      await expect(connectButton(page)).toBeEnabled();

      await urlInput.fill(`http://127.0.0.1:${closedPort}/`);
      await connectButton(page).click();
      await expect(logLines.last()).toContainText("The URL's scheme must be either 'ws' or 'wss'");

      await urlInput.fill(`ws://127.0.0.1:${closedPort}/`);
      await connectButton(page).click();
      await expect(logLines.filter({ hasText: 'Error: connection failed' })).toHaveCount(1);
      await expect(card(page, 'Logs')).not.toContainText('[object Event]');
      await expect(card(page, 'Send')).toHaveCount(0);
      await expect(connectButton(page)).toBeEnabled();

      await urlInput.fill(`ws://127.0.0.1:${server.port}/recover`);
      await page.getByLabel('Token', { exact: true }).fill('recover token');
      await connectButton(page).click();
      await expect.poll(() => server.connections.length).toBe(1);
      const connection = server.connections[0]!;
      expect(connection.pathname).toBe('/recover');
      expect(connection.searchParams.get('token')).toBe('recover token');
      await expect(logLines.filter({ hasText: 'WebSocket Connection opened' })).toHaveCount(1);
    } finally {
      await server.close();
    }
  });
});