#!/usr/bin/env node
// Host-side pull agent (same pattern as the main Virki's approval agent, simplified).
// The GitHub "approve release" workflow writes a pointer (commit + image digests) to the `deploy-approval` branch.
// This agent runs on the server from a systemd timer, reads the pointer, and applies it with docker compose.
// Rules: off unless VIRKIOS_AUTOMATED_DEPLOY_ENABLED=true; images only by digest; a failure rolls back to the
// previous release and is never retried automatically; an unfinished attempt blocks every later run.
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { envFileFor, validatePointer } from './lib/pointer.mjs';

// The stack's own settings (VIRKIOS_STACK_ENV_FILE, for example /srv/virkios/.env.production) come first and the release
// digests file last: with several --env-file flags the later file wins, so the approved digests can never be overridden.
function composeArgs(env, envFile, ...rest) {
  const files = [env.VIRKIOS_STACK_ENV_FILE, envFile].filter(Boolean).flatMap((file) => ['--env-file', file]);
  return ['compose', '-p', env.VIRKIOS_COMPOSE_PROJECT || 'virkios', '-f', env.VIRKIOS_COMPOSE_FILE, ...files, ...rest];
}

export async function runAgent({ env, deps }) {
  const { fetchPointer, isOnMain, readState, writeState, writeEnvFile, run, healthCheck, now, log } = deps;
  if (env.VIRKIOS_AUTOMATED_DEPLOY_ENABLED !== 'true') return { status: 'disabled' };

  const state = readState() ?? {};
  if (state.attempted) {
    log({ level: 'error', event: 'blocked-unfinished-attempt', sha: state.attempted.sha });
    return { status: 'blocked-unfinished-attempt' };
  }

  let pointer;
  try {
    pointer = validatePointer(await fetchPointer());
  } catch (error) {
    log({ level: 'error', event: 'invalid-pointer', message: error.message });
    return { status: 'invalid-pointer' };
  }
  if (state.deployed?.sha === pointer.sha && JSON.stringify(state.deployed.images) === JSON.stringify(pointer.images)) return { status: 'up-to-date' };
  if (state.failed?.sha === pointer.sha) return { status: 'skipped-failed' };
  if (!(await isOnMain(pointer.sha))) {
    log({ level: 'error', event: 'not-on-main', sha: pointer.sha });
    return { status: 'not-on-main' };
  }

  state.attempted = { sha: pointer.sha, at: new Date(now()).toISOString() };
  writeState(state);

  const envFile = writeEnvFile(`${pointer.sha}.env`, envFileFor(pointer));
  const previousEnv = state.deployed?.envFile;
  try {
    if (deps.backupConfig) await deps.backupConfig();
    const login = await run('docker', ['login', 'ghcr.io', '-u', env.GHCR_USER, '--password-stdin'], { input: env.GHCR_READ_TOKEN });
    if (login.code !== 0) throw new Error('registry login failed');
    if (env.VIRKIOS_SOURCE_DIR) {
      // The sub-app nginx configs are mounted from this checkout, so it must be exactly the approved commit.
      const fetch = await run('git', ['-C', env.VIRKIOS_SOURCE_DIR, 'fetch', '--quiet', 'origin']);
      if (fetch.code !== 0) throw new Error('git fetch failed');
      const checkout = await run('git', ['-C', env.VIRKIOS_SOURCE_DIR, 'checkout', '--quiet', '--detach', pointer.sha]);
      if (checkout.code !== 0) throw new Error('git checkout failed');
    }
    const pull = await run('docker', composeArgs(env, envFile, 'pull'));
    if (pull.code !== 0) throw new Error('image pull failed');
    const up = await run('docker', composeArgs(env, envFile, 'up', '-d', '--wait', '--wait-timeout', '300', '--remove-orphans'));
    if (up.code !== 0) throw new Error('compose up failed');
    await healthCheck();
  } catch (error) {
    let rolledBack = false;
    if (previousEnv) {
      // The sub-app nginx configs are mounted from the checkout, so it goes back to the previous commit first.
      if (env.VIRKIOS_SOURCE_DIR && state.deployed?.sha) {
        await run('git', ['-C', env.VIRKIOS_SOURCE_DIR, 'checkout', '--quiet', '--detach', state.deployed.sha]);
      }
      const back = await run('docker', composeArgs(env, previousEnv, 'up', '-d', '--wait', '--wait-timeout', '300', '--remove-orphans'));
      rolledBack = back.code === 0;
    }
    const next = { ...(readState() ?? state) };
    delete next.attempted;
    next.failed = { sha: pointer.sha, at: new Date(now()).toISOString(), error: error.message, rolledBack };
    writeState(next);
    log({ level: 'error', event: 'deploy-failed', sha: pointer.sha, error: error.message, rolledBack });
    return { status: 'failed', rolledBack };
  }

  const done = { ...state };
  delete done.attempted;
  delete done.failed;
  done.deployed = { sha: pointer.sha, images: pointer.images, envFile, at: new Date(now()).toISOString() };
  writeState(done);
  log({ level: 'info', event: 'deployed', sha: pointer.sha });
  return { status: 'deployed' };
}

function exec(command, args, { input } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => resolve({ code: 127, stdout, stderr: String(error.message) }));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input ?? '');
  });
}

async function main(env) {
  const stateDir = env.VIRKIOS_STATE_DIR;
  if (!stateDir || !stateDir.startsWith('/')) throw new Error('VIRKIOS_STATE_DIR must be an absolute path');
  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  const statePath = join(stateDir, 'state.json');
  const repo = env.VIRKIOS_REPO || 'bielxdh3/VirkiOS';
  const port = env.VIRKI_PORT || '8473';
  if (!env.VIRKIOS_SOURCE_DIR || !env.VIRKIOS_COMPOSE_FILE) throw new Error('VIRKIOS_SOURCE_DIR and VIRKIOS_COMPOSE_FILE are required');
  const gh = async (path) => {
    const result = await exec('gh', ['api', path]);
    if (result.code !== 0) throw new Error(`gh api failed: ${path}`);
    return JSON.parse(result.stdout);
  };
  const deps = {
    fetchPointer: async () => {
      const file = await gh(`repos/${repo}/contents/pointer.json?ref=deploy-approval`);
      return JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'));
    },
    isOnMain: async (sha) => ['identical', 'ahead'].includes((await gh(`repos/${repo}/compare/${sha}...main`)).status),
    readState: () => (existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : null),
    writeState: (value) => {
      const temp = `${statePath}.tmp`;
      writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
      renameSync(temp, statePath);
      chmodSync(statePath, 0o600);
    },
    writeEnvFile: (name, text) => {
      const path = join(stateDir, name);
      writeFileSync(path, text, { mode: 0o600 });
      return path;
    },
    run: exec,
    healthCheck: async () => {
      for (const url of [`http://127.0.0.1:${port}/`, `http://127.0.0.1:${port}/api/health`]) {
        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      }
    },
    backupConfig: env.VIRKIOS_BACKUP_COMMAND
      ? async () => {
          const result = await exec('sh', ['-c', env.VIRKIOS_BACKUP_COMMAND]);
          if (result.code !== 0) throw new Error('configuration backup failed');
        }
      : undefined,
    now: Date.now,
    log: (entry) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...entry })),
  };
  const result = await runAgent({ env, deps });
  console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'agent-run', status: result.status }));
  return result.status === 'failed' || result.status === 'invalid-pointer' || result.status === 'not-on-main' || result.status.startsWith('blocked') ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.env).then((code) => process.exit(code), (error) => { console.error(error.message); process.exit(1); });
}
