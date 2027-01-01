import { describe, expect, it } from 'vitest';
import { runOfficeItem } from './define-office-tool';
import { ConvertFailedError, EngineFailedError, LockedError } from './service';
import type { OfficeEngine } from './service';

const bytes = new Uint8Array([1, 2, 3]);
const ok: OfficeEngine = async () => bytes;
const failing = (error: Error): OfficeEngine => async () => { throw error; };
// A real (if tiny) OOXML zip signature so preflight accepts the file before the fake engine runs.
const DOCX = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
const doc = (name = 'a.docx') => new File([DOCX], name);

describe('runOfficeItem', () => {
  it('returns the converted file with its sizes', async () => {
    const r = await runOfficeItem({ id: '1', file: doc('Plan.docx') }, 'pdf', ok);
    expect(r).toMatchObject({ id: '1', status: 'ok', name: 'Plan.pdf', bytesBefore: DOCX.length, bytesAfter: 3 });
    expect(r.blob).toBeInstanceOf(File);
  });

  it('asks for a password when the document is protected, and says so when the typed one is wrong', async () => {
    const locked = failing(new LockedError('x'));
    expect(await runOfficeItem({ id: '1', file: doc() }, 'pdf', locked)).toEqual({ id: '1', status: 'locked' });
    expect(await runOfficeItem({ id: '1', file: doc(), password: 'nope' }, 'pdf', locked)).toEqual({ id: '1', status: 'locked', error: { code: 'wrong-password' } });
  });

  it('gives each failure its own code, so the screen can explain it', async () => {
    const code = async (file: File, to: 'pdf' | 'docx', engine: OfficeEngine) => (await runOfficeItem({ id: '1', file }, to, engine)).error?.code;
    expect(await code(doc('a.png'), 'pdf', ok)).toBe('unknown-format');
    expect(await code(doc('a.docx'), 'docx', ok)).toBe('same-format');
    expect(await code(doc('a.xlsx'), 'docx', ok)).toBe('unsupported-pair');
    expect(await code(doc(), 'pdf', failing(new ConvertFailedError('bad')))).toBe('convert-failed');
    expect(await code(doc(), 'pdf', failing(new EngineFailedError('offline')))).toBe('engine-failed');
  });

  it('does not hide an unexpected error, nor an abort', async () => {
    await expect(runOfficeItem({ id: '1', file: doc() }, 'pdf', failing(new TypeError('boom')))).rejects.toThrow('boom');
    await expect(runOfficeItem({ id: '1', file: doc() }, 'pdf', failing(new DOMException('Aborted', 'AbortError')))).rejects.toThrow('Aborted');
  });
});
