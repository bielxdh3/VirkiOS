// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { checkFile } from './file-check';

const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const accept = { mime: ['application/pdf'], ext: ['.pdf'], magic: [PDF] };

const file = (bytes: number[] | string, name: string, type = '') => new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name, { type });

describe('checkFile', () => {
  it('accepts a real PDF', async () => {
    expect(await checkFile(file('%PDF-1.7 ...', 'a.pdf', 'application/pdf'), accept)).toBe('ok');
  });

  it('refuses a .pdf whose content is a PNG', async () => {
    expect(await checkFile(file(PNG, 'foto.pdf', 'application/pdf'), accept)).toBe('tipo');
  });

  it('refuses a wrong extension and a contradicting declared type', async () => {
    expect(await checkFile(file('%PDF-1', 'a.txt'), accept)).toBe('tipo');
    expect(await checkFile(file('%PDF-1', 'a.pdf', 'image/png'), accept)).toBe('tipo');
  });

  it('accepts an empty declared type and upper-case extension', async () => {
    expect(await checkFile(file('%PDF-1', 'A.PDF'), accept)).toBe('ok');
  });

  it('refuses files over the size limit before looking at the type', async () => {
    expect(await checkFile(file('%PDF-1.7 0123456789', 'a.pdf'), accept, { maxBytes: 5 })).toBe('grande');
  });

  it('supports wildcard mime and no magic', async () => {
    expect(await checkFile(file('x', 'a.png', 'image/png'), { mime: ['image/*'], ext: ['png'] })).toBe('ok');
    expect(await checkFile(file('x', 'a.png', 'text/plain'), { mime: ['image/*'], ext: ['png'] })).toBe('tipo');
  });

  it('infers a missing video MIME from known extensions without accepting other files', async () => {
    const video = { mime: ['video/*'], ext: [] };

    expect(await checkFile(file('video', 'film.mp4'), video)).toBe('ok');
    expect(await checkFile(file('text', 'notes.txt'), video)).toBe('tipo');
  });

  it('refuses a file shorter than the signature', async () => {
    expect(await checkFile(file('%P', 'a.pdf'), accept)).toBe('tipo');
  });
});
