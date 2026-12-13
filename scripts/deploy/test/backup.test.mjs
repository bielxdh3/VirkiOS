import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBackup, restoreBackup } from '../backup-config.mjs';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'virkios-backup-'));
  const source = join(dir, 'srv');
  mkdirSync(join(source, 'nested'), { recursive: true });
  writeFileSync(join(source, '.env.production'), 'VIRKI_TRUSTED_PROXY_CIDR=172.18.0.0/16\nCLOUDFLARE_TUNNEL_TOKEN=super-secret-token-value\n');
  writeFileSync(join(source, 'docker-compose.prod.yml'), 'services: {}\n');
  writeFileSync(join(source, 'nested', 'agent.env'), 'GH_TOKEN=ghp_secretsecretsecret\n');
  return { dir, source, files: ['.env.production', 'docker-compose.prod.yml', 'nested/agent.env'] };
}

test('encrypts: the archive contains none of the secrets in clear text', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'backup.vkbak');
  createBackup({ baseDir: source, files, out, passphrase: 'correct horse battery staple' });
  const bytes = readFileSync(out);
  assert.ok(bytes.length > 100);
  for (const secret of ['super-secret-token-value', 'ghp_secretsecretsecret', 'CLOUDFLARE_TUNNEL_TOKEN', 'docker-compose']) {
    assert.equal(bytes.includes(Buffer.from(secret)), false, secret);
  }
  if (process.platform !== 'win32') assert.equal(statSync(out).mode & 0o077, 0, 'backup must be owner-only');
});

test('round trip restores every file with the same content', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'backup.vkbak');
  createBackup({ baseDir: source, files, out, passphrase: 'pass phrase one' });
  const target = join(dir, 'restored');
  const restored = restoreBackup({ file: out, targetDir: target, passphrase: 'pass phrase one' });
  assert.deepEqual([...restored].sort(), [...files].sort());
  for (const file of files) {
    assert.equal(readFileSync(join(target, file), 'utf8'), readFileSync(join(source, file), 'utf8'), file);
  }
});

test('a wrong passphrase fails and writes nothing', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'backup.vkbak');
  createBackup({ baseDir: source, files, out, passphrase: 'right passphrase one' });
  const target = join(dir, 'restored');
  assert.throws(() => restoreBackup({ file: out, targetDir: target, passphrase: 'wrong passphrase one' }), /passphrase|corrupt/i);
  assert.equal(existsSync(target), false);
});

test('a tampered archive is rejected', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'backup.vkbak');
  createBackup({ baseDir: source, files, out, passphrase: 'tamper passphrase' });
  const bytes = readFileSync(out);
  bytes[bytes.length - 5] ^= 0xff;
  writeFileSync(out, bytes);
  assert.throws(() => restoreBackup({ file: out, targetDir: join(dir, 'r'), passphrase: 'tamper passphrase' }), /passphrase|corrupt/i);
});

test('refuses an empty or short passphrase, and paths that escape the base directory', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'b.vkbak');
  assert.throws(() => createBackup({ baseDir: source, files, out, passphrase: '' }), /passphrase/i);
  assert.throws(() => createBackup({ baseDir: source, files, out, passphrase: 'short' }), /passphrase/i);
  assert.throws(() => createBackup({ baseDir: source, files: ['../outside'], out, passphrase: 'long enough pass' }), /path/i);
  assert.throws(() => createBackup({ baseDir: source, files: ['missing.env'], out, passphrase: 'long enough pass' }), /missing/i);
});

test('restore will not overwrite existing files and never writes outside the target', () => {
  const { dir, source, files } = fixture();
  const out = join(dir, 'b.vkbak');
  createBackup({ baseDir: source, files, out, passphrase: 'long enough pass' });
  const target = join(dir, 'restored');
  restoreBackup({ file: out, targetDir: target, passphrase: 'long enough pass' });
  assert.throws(() => restoreBackup({ file: out, targetDir: target, passphrase: 'long enough pass' }), /exists|overwrite/i);
  restoreBackup({ file: out, targetDir: target, passphrase: 'long enough pass', force: true });
  assert.deepEqual(readdirSync(dir).sort(), ['b.vkbak', 'restored', 'srv']);
});
