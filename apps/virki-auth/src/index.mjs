import { createServer } from 'node:http';
import pg from 'pg';
import { createVirkiOidcClient, randomRpSessionId } from '../sdk/dist/index.js';
import { EncryptedPostgresTransactionStore } from '../sdk/dist/postgres-store.js';
import { startCleanup } from './cleanup.mjs';
import { loadConfig } from './config.mjs';
import { applySchema } from './schema.mjs';
import { sessionCryptoKey } from './security.mjs';
import { createRpHandler } from './server.mjs';

const log = (entry) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry }));

async function main() {
  const config = loadConfig(process.env);
  const pool = new pg.Pool(config.database);
  try {
    await pool.query('SELECT 1');
    await applySchema(pool);
    const oidc = await createVirkiOidcClient({
      issuer: config.issuer,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri: config.redirectUri,
      store: new EncryptedPostgresTransactionStore(pool, config.key),
      ...(config.cloudflareAccess ? { cloudflareAccess: config.cloudflareAccess } : {}),
    });
    const handler = createRpHandler({
      oidc, db: pool, origin: config.origin, issuer: config.issuer, sessionKey: sessionCryptoKey(config.key),
      revokeOnLogout: config.revokeOnLogout, generateId: randomRpSessionId,
    });
    const stopCleanup = await startCleanup(pool, { log });
    const server = createServer(handler);
    server.on('clientError', (_error, socket) => socket.destroy());
    server.listen(config.port, '0.0.0.0', () => log({ level: 'info', event: 'listening', port: config.port }));
    const close = () => { stopCleanup(); server.close(() => { void pool.end(); }); };
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
  } catch (error) {
    await pool.end();
    throw error;
  }
}

main().catch(() => {
  // No configuration values, credentials, callback URLs or stack traces.
  console.error('Auth service startup failed. Check the configuration, the database and the issuer.');
  process.exitCode = 1;
});
