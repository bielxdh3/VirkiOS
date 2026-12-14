import assert from 'node:assert/strict';
import test from 'node:test';
import { SERVICES, envFileFor } from '../lib/pointer.mjs';
import { runAgent } from '../approval-agent.mjs';

const sha = 'b'.repeat(40);
const digests = (c) => Object.fromEntries(SERVICES.map((s, i) => [s, `sha256:${String((i + c) % 10).repeat(64)}`]));
const pointerFor = (s = sha, c = 1) => ({ version: 1, sha: s, run_id: 7, approved_at: '2026-12-13T10:00:00.000Z', images: digests(c) });
const TOKEN = 'ghcr-read-token-SECRET-123';

function harness({ pointer = pointerFor(), state = null, onMain = true, failOn = null, env = {}, healthFails = false } = {}) {
  const commands = [];
  const files = new Map();
  const logs = [];
  let saved = state;
  const writes = [];
  const deps = {
    fetchPointer: async () => structuredClone(pointer),
    isOnMain: async () => onMain,
    readState: () => (saved ? structuredClone(saved) : null),
    writeState: (value) => { saved = structuredClone(value); writes.push(structuredClone(value)); },
    writeEnvFile: (name, text) => { files.set(name, text); return `/state/${name}`; },
    run: async (command, args, options = {}) => {
      commands.push({ command, args: [...args], input: options.input });
      if (failOn && args.join(' ').includes(failOn)) return { code: 1, stdout: '', stderr: `boom ${failOn}` };
      return { code: 0, stdout: '', stderr: '' };
    },
    healthCheck: async () => { if (healthFails) throw new Error('portal not healthy'); },
    backupConfig: async () => { commands.push({ command: 'backup' }); },
    now: () => Date.parse('2026-12-13T12:00:00Z'),
    log: (entry) => logs.push(entry),
  };
  const fullEnv = { VIRKIOS_AUTOMATED_DEPLOY_ENABLED: 'true', GHCR_READ_TOKEN: TOKEN, GHCR_USER: 'bielxdh3', VIRKIOS_COMPOSE_FILE: '/srv/virkios/docker-compose.prod.yml', VIRKIOS_COMPOSE_PROJECT: 'virkios', VIRKIOS_SOURCE_DIR: '/srv/virkios', ...env };
  return { deps, env: fullEnv, commands, files, logs, state: () => saved, writes };
}

test('does nothing unless automated deploy is explicitly enabled', async () => {
  const h = harness({ env: { VIRKIOS_AUTOMATED_DEPLOY_ENABLED: 'false' } });
  assert.equal((await runAgent({ env: h.env, deps: h.deps })).status, 'disabled');
  assert.equal(h.commands.length, 0);
  assert.equal(h.state(), null);
});

test('rejects an invalid pointer before running anything', async () => {
  const h = harness({ pointer: { ...pointerFor(), sha: 'nope' } });
  assert.equal((await runAgent({ env: h.env, deps: h.deps })).status, 'invalid-pointer');
  assert.equal(h.commands.length, 0);
});

test('refuses a pointer whose commit is not on main', async () => {
  const h = harness({ onMain: false });
  assert.equal((await runAgent({ env: h.env, deps: h.deps })).status, 'not-on-main');
  assert.equal(h.commands.length, 0);
});

test('deploys a new pointer: backup, login, pull, up --wait, health, then records it', async () => {
  const h = harness();
  const result = await runAgent({ env: h.env, deps: h.deps });
  assert.equal(result.status, 'deployed');
  const names = h.commands.map((c) => (c.command === 'backup' ? 'backup' : `${c.command} ${c.args.slice(0, 14).join(' ')}`));
  assert.equal(names[0], 'backup');
  assert.match(names[1], /^docker login ghcr\.io/);
  const checkout = names.findIndex((n) => n.startsWith(`git -C /srv/virkios checkout --quiet --detach ${sha}`));
  assert.ok(checkout > 0, 'the host checkout moves to the approved commit (the nginx configs of the sub-apps come from it)');
  assert.ok(names.findIndex((n) => /compose .*pull/.test(n)) > checkout, 'pull after checkout');
  assert.ok(names.some((n) => /compose .*up -d --wait/.test(n)), 'up --wait');
  assert.deepEqual(h.state().deployed.sha, sha);
  assert.equal(h.state().attempted, undefined);
  assert.equal(h.files.get(`${sha}.env`), envFileFor(pointerFor()));
});

test('the registry token goes through stdin only, never argv, state or logs', async () => {
  const h = harness();
  await runAgent({ env: h.env, deps: h.deps });
  const login = h.commands.find((c) => c.command === 'docker' && c.args[0] === 'login');
  assert.equal(login.input, TOKEN);
  assert.ok(login.args.includes('--password-stdin'));
  assert.equal(JSON.stringify(h.commands.map((c) => c.args)).includes(TOKEN), false);
  assert.equal(JSON.stringify(h.writes).includes(TOKEN), false);
  assert.equal(JSON.stringify(h.logs).includes(TOKEN), false);
});

test('is a no-op when the approved release is already running', async () => {
  const first = harness();
  await runAgent({ env: first.env, deps: first.deps });
  const again = harness({ state: first.state() });
  assert.equal((await runAgent({ env: again.env, deps: again.deps })).status, 'up-to-date');
  assert.equal(again.commands.length, 0);
});

test('a failed health check rolls back to the previous release and is never retried', async () => {
  const previous = harness();
  await runAgent({ env: previous.env, deps: previous.deps });
  const newer = 'c'.repeat(40);
  const h = harness({ pointer: pointerFor(newer, 3), state: previous.state(), healthFails: true });
  const result = await runAgent({ env: h.env, deps: h.deps });
  assert.equal(result.status, 'failed');
  assert.equal(result.rolledBack, true);
  const ups = h.commands.filter((c) => c.command === 'docker' && c.args.includes('up'));
  assert.equal(ups.length, 2, 'new release, then rollback');
  assert.ok(ups[1].args.includes(`/state/${sha}.env`), 'rollback uses the previous env file');
  assert.equal(h.state().failed.sha, newer);
  assert.equal(h.state().deployed.sha, sha);

  const retry = harness({ pointer: pointerFor(newer, 3), state: h.state() });
  assert.equal((await runAgent({ env: retry.env, deps: retry.deps })).status, 'skipped-failed');
  assert.equal(retry.commands.length, 0);
});

test('a failed pull stops before up and reports failure without touching the running release', async () => {
  const h = harness({ failOn: 'pull' });
  const result = await runAgent({ env: h.env, deps: h.deps });
  assert.equal(result.status, 'failed');
  assert.equal(h.commands.some((c) => c.args?.includes('up')), false);
  assert.equal(h.state().deployed, undefined);
});

test('an attempt left unfinished blocks every later run until an operator clears it', async () => {
  const h = harness({ state: { attempted: { sha, at: '2026-12-13T11:00:00.000Z' } } });
  assert.equal((await runAgent({ env: h.env, deps: h.deps })).status, 'blocked-unfinished-attempt');
  assert.equal(h.commands.length, 0);
});

test('marks the attempt in the state before any command runs', async () => {
  const h = harness();
  await runAgent({ env: h.env, deps: h.deps });
  assert.equal(h.writes[0].attempted.sha, sha);
});

test('a rollback also moves the host checkout back to the previous commit before compose up', async () => {
  const previous = harness();
  await runAgent({ env: previous.env, deps: previous.deps });
  const newer = 'c'.repeat(40);
  const h = harness({ pointer: pointerFor(newer, 3), state: previous.state(), healthFails: true });
  await runAgent({ env: h.env, deps: h.deps });
  const lines = h.commands.map((c) => (c.command === 'backup' ? 'backup' : `${c.command} ${c.args.join(' ')}`));
  const rollbackUp = lines.findLastIndex((line) => /docker compose .* up /.test(line));
  const restore = lines.findLastIndex((line) => line.startsWith(`git -C /srv/virkios checkout --quiet --detach ${sha}`));
  assert.ok(restore > -1, 'the checkout returns to the previous commit');
  assert.ok(restore < rollbackUp, 'before the rollback compose up');
  const forward = lines.findIndex((line) => line.startsWith(`git -C /srv/virkios checkout --quiet --detach ${newer}`));
  assert.ok(forward > -1 && forward < restore, 'it had moved to the new commit first');
});

test('the stack env file and the release digests both reach docker compose, digests last so they win', async () => {
  const h = harness({ env: { VIRKIOS_STACK_ENV_FILE: '/srv/virkios/.env.production' } });
  await runAgent({ env: h.env, deps: h.deps });
  const composeCalls = h.commands.filter((c) => c.command === 'docker' && c.args[0] === 'compose');
  assert.ok(composeCalls.length >= 2);
  for (const call of composeCalls) {
    const files = call.args.flatMap((arg, i) => (arg === '--env-file' ? [call.args[i + 1]] : []));
    assert.deepEqual(files, ['/srv/virkios/.env.production', `/state/${sha}.env`]);
  }
});

test('without a stack env file only the digests file is passed', async () => {
  const h = harness();
  await runAgent({ env: h.env, deps: h.deps });
  const call = h.commands.find((c) => c.command === 'docker' && c.args[0] === 'compose');
  assert.equal(call.args.filter((arg) => arg === '--env-file').length, 1);
});
