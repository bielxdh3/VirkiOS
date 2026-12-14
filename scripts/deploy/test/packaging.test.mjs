import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const SERVICES = ['portal', 'api', 'auth', 'bentopdf', 'cyberchef', 'omnitools', 'whisper'];

test('publish workflow: builds on pull requests without pushing, publishes only from main', () => {
  const wf = read('.github/workflows/publish-images.yml');
  assert.match(wf, /pull_request:/);
  assert.match(wf, /push:\s*\n\s*branches: \[main\]/);
  assert.match(wf, /push: \$\{\{ github\.event_name != 'pull_request' \}\}/);
  assert.match(wf, /if: github\.event_name != 'pull_request'[\s\S]*docker\/login-action/);
  assert.match(wf, /packages: write/);
  assert.match(wf, /attest-build-provenance/);
  assert.match(wf, /push-to-registry: true/);
  for (const service of SERVICES) assert.ok(wf.includes(`name: ${service}`), service);
  assert.match(wf, /WASM_ORIGIN=/);
  assert.ok(wf.includes('name: auth'), 'auth image');
  assert.doesNotMatch(wf, /:latest/, 'no mutable tags');
  assert.doesNotMatch(wf, /secrets\.(?!GITHUB_TOKEN)/, 'only the built-in token');
});

test('approve workflow: manual, owner-only, production environment, writes the pointer to its own branch', () => {
  const wf = read('.github/workflows/approve-release.yml');
  assert.match(wf, /workflow_dispatch:/);
  assert.doesNotMatch(wf, /\n  push:|\n  pull_request:|\n  schedule:/);
  assert.match(wf, /github\.actor == github\.repository_owner/);
  assert.match(wf, /github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /environment:\s*\n\s*name: production/);
  assert.match(wf, /gh attestation verify/);
  assert.match(wf, /deploy-approval/);
  assert.match(wf, /scripts\/deploy\/make-pointer\.mjs/);
});

test('production compose: images by digest only, healthchecks, log rotation, limits, loopback port, private database', () => {
  const text = read('docker-compose.prod.yml');
  assert.doesNotMatch(text, /^\s+build:/m, 'production never builds');
  for (const service of SERVICES) {
    assert.match(text, new RegExp(`virkios-${service}@\\$\\{VIRKI_${service.toUpperCase()}_DIGEST:\\?`), `${service} image by required digest`);
  }
  assert.equal((text.match(/^\s+healthcheck:/gm) ?? []).length, 8);
  assert.match(text, /max-size: \$\{VIRKI_LOG_MAX_SIZE:-10m\}/);
  assert.equal((text.match(/^\s+logging: \*logging/gm) ?? []).length, 8);
  assert.equal((text.match(/^\s+mem_limit:/gm) ?? []).length, 8);
  assert.match(text, /127\.0\.0\.1:\$\{VIRKI_PORT:-8473\}:8080/);
  assert.match(text, /auth-db:\s*\n\s+internal: true/);
  assert.match(text, /postgres:17-alpine@sha256:[0-9a-f]{64}/);
  assert.doesNotMatch(text.slice(text.indexOf('virki-db:'), text.indexOf('virki-auth:')), /ports:/, 'the database publishes no port');
});

test('systemd units: the agent runs under flock on a timer and is hardened', () => {
  const service = read('deploy/systemd/virkios-agent.service');
  const timer = read('deploy/systemd/virkios-agent.timer');
  assert.match(service, /ExecStart=.*flock -n .*node .*approval-agent\.mjs/);
  assert.match(service, /EnvironmentFile=/);
  assert.match(service, /NoNewPrivileges=true/);
  assert.match(timer, /OnUnitActiveSec=5min/);
  assert.match(timer, /\[Install\][\s\S]*WantedBy=timers\.target/);
  assert.doesNotMatch(service + timer, /ghp_|github_pat_|password\s*=/i);
});

test('production env example lists the variables and no secrets', () => {
  assert.ok(existsSync(new URL('deploy/env.production.example', root)));
  const text = read('deploy/env.production.example');
  for (const name of ['VIRKI_PORT', 'VIRKI_TRUSTED_PROXY_CIDR', 'VIRKIOS_AUTOMATED_DEPLOY_ENABLED', 'GHCR_READ_TOKEN']) assert.ok(text.includes(name), name);
  assert.doesNotMatch(text, /ghp_[A-Za-z0-9]{10}|github_pat_|eyJ[A-Za-z0-9]{20}/);
});

test('the hardened agent unit can write everywhere the env example tells it to', () => {
  const service = read('deploy/systemd/virkios-agent.service');
  const env = read('deploy/env.production.example');
  const writable = (service.match(/^ReadWritePaths=(.*)$/m)?.[1] ?? '').split(/\s+/);
  const backupCommand = env.match(/^VIRKIOS_BACKUP_COMMAND=(.*)$/m)?.[1] ?? '';
  const backupFile = backupCommand.match(/(\/var\/backups\/[^\s]+)/)?.[1];
  assert.ok(backupFile, 'the example names a backup file');
  assert.ok(writable.some((dir) => backupFile.startsWith(`${dir}/`)), `ReadWritePaths (${writable.join(' ')}) covers ${backupFile}`);
  const stateDir = env.match(/^VIRKIOS_STATE_DIR=(.*)$/m)?.[1];
  assert.ok(writable.includes(stateDir), 'the state directory is writable');
  assert.ok(writable.includes('/srv/virkios'), 'the source checkout is writable');
  assert.match(env, /^VIRKIOS_STACK_ENV_FILE=\/srv\/virkios\/\.env\.production$/m);
});

test('the production env example lists every variable the agent reads', () => {
  const agent = read('scripts/deploy/approval-agent.mjs');
  const example = read('deploy/env.production.example');
  const used = new Set([...agent.matchAll(/\benv\.([A-Z][A-Z0-9_]+)/g)].map((match) => match[1]));
  used.add('GH_TOKEN'); // read by the gh CLI the agent runs
  assert.ok(used.size >= 10, 'found the variables the agent reads');
  for (const name of [...used].sort()) {
    assert.match(example, new RegExp(`^#?\\s*${name}=`, 'm'), `${name} is missing from deploy/env.production.example`);
  }
});
