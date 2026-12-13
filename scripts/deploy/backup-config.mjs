#!/usr/bin/env node
// Encrypted backup and restore of the deploy configuration (compose file, env files, agent env, systemd units).
// Format: "VKBAK1" | salt(16) | iv(12) | tag(16) | ciphertext. Key: scrypt(passphrase, salt). AES-256-GCM.
// The plaintext is a JSON list of {path, mode, data(base64)}. Nothing is written in clear text, ever.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAGIC = Buffer.from('VKBAK1');
const MIN_PASSPHRASE = 12;

function key(passphrase, salt) {
  return scryptSync(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
}

function checkPassphrase(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < MIN_PASSPHRASE) {
    throw new Error(`The passphrase must have at least ${MIN_PASSPHRASE} characters.`);
  }
}

function safeRelative(path) {
  const clean = normalize(path);
  if (isAbsolute(clean) || clean.startsWith('..') || clean.split(sep).includes('..')) throw new Error(`Unsafe path: ${path}`);
  return clean;
}

export function createBackup({ baseDir, files, out, passphrase }) {
  checkPassphrase(passphrase);
  const entries = files.map((file) => {
    const relative = safeRelative(file);
    const full = join(baseDir, relative);
    if (!existsSync(full)) throw new Error(`File is missing: ${relative}`);
    return { path: relative.split(sep).join('/'), mode: statSync(full).mode & 0o777, data: readFileSync(full).toString('base64') };
  });
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(passphrase, salt), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ version: 1, created: new Date().toISOString(), entries }), 'utf8'), cipher.final()]);
  writeFileSync(out, Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), body]), { mode: 0o600 });
  chmodSync(out, 0o600);
  return entries.map((entry) => entry.path);
}

export function restoreBackup({ file, targetDir, passphrase, force = false }) {
  checkPassphrase(passphrase);
  const bytes = readFileSync(file);
  const headerLength = MAGIC.length + 16 + 12 + 16;
  if (bytes.length <= headerLength || !bytes.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Not a Virki OS backup, or the file is corrupt.');
  const salt = bytes.subarray(MAGIC.length, MAGIC.length + 16);
  const iv = bytes.subarray(MAGIC.length + 16, MAGIC.length + 28);
  const tag = bytes.subarray(MAGIC.length + 28, headerLength);
  let plain;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(passphrase, salt), iv);
    decipher.setAuthTag(tag);
    plain = Buffer.concat([decipher.update(bytes.subarray(headerLength)), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('Wrong passphrase, or the backup is corrupt.');
  }
  const { entries } = JSON.parse(plain);
  const base = resolve(targetDir);
  const planned = entries.map((entry) => {
    const relative = safeRelative(entry.path);
    const full = resolve(base, relative);
    if (full !== base && !full.startsWith(base + sep)) throw new Error(`Unsafe path: ${entry.path}`);
    if (!force && existsSync(full)) throw new Error(`File exists, not overwriting without --force: ${relative}`);
    return { relative, full, entry };
  });
  for (const { full, entry } of planned) {
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, Buffer.from(entry.data, 'base64'), { mode: entry.mode });
  }
  return planned.map((item) => item.relative.split(sep).join('/'));
}

// CLI: backup-config.mjs backup <baseDir> <out.vkbak> <file>...   |   restore <file.vkbak> <targetDir> [--force]
// The passphrase comes from VIRKIOS_BACKUP_PASSPHRASE or VIRKIOS_BACKUP_PASSPHRASE_FILE, never from argv.
function passphraseFromEnv(env) {
  if (env.VIRKIOS_BACKUP_PASSPHRASE_FILE) return readFileSync(env.VIRKIOS_BACKUP_PASSPHRASE_FILE, 'utf8').replace(/\r?\n$/, '');
  return env.VIRKIOS_BACKUP_PASSPHRASE;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [command, ...args] = process.argv.slice(2);
  try {
    const passphrase = passphraseFromEnv(process.env);
    if (command === 'backup' && args.length >= 3) {
      const [baseDir, out, ...files] = args;
      console.log(`Backed up ${createBackup({ baseDir, files, out, passphrase }).length} file(s) to ${out}`);
    } else if (command === 'restore' && args.length >= 2) {
      const restored = restoreBackup({ file: args[0], targetDir: args[1], passphrase, force: args.includes('--force') });
      console.log(`Restored ${restored.length} file(s) into ${args[1]}`);
    } else {
      console.error('Usage: backup-config.mjs backup <baseDir> <out.vkbak> <file>... | restore <file.vkbak> <targetDir> [--force]');
      process.exit(2);
    }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
