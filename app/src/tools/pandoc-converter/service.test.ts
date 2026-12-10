// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';
import { pandocArgs } from './args';
import { detectInputFormat } from './formats';
import { PandocEngineError } from './runner';
import { PandocError, UnknownFormatError, convertWithPandoc } from './service';
import type { PandocRunner } from './runner';

const calls = vi.hoisted(() => ({ jobs: [] as unknown[], result: null as unknown }));

vi.mock('./runner', async (original) => ({
  ...(await original<object>()),
  runPandoc: async (job: unknown) => {
    calls.jobs.push(job);
    if (calls.result instanceof Error) {
      throw calls.result;
    }
    return calls.result;
  },
}));

beforeEach(() => {
  calls.jobs = [];
  calls.result = { code: 0, stderr: '', output: new Uint8Array([104, 105]) };
});

const md = () => new File(['# Hi'], 'My Notes.md', { type: 'text/markdown' });

describe('detectInputFormat', () => {
  it('reads the format from the extension', () => {
    expect(detectInputFormat('a.MD')).toBe('markdown');
    expect(detectInputFormat('a.tex')).toBe('latex');
    expect(detectInputFormat('a.docx')).toBe('docx');
    expect(detectInputFormat('a.xyz')).toBeNull();
    expect(detectInputFormat('noext')).toBeNull();
  });
});

describe('pandocArgs', () => {
  const base = { from: 'markdown', to: 'html', standalone: true, noWrap: true, inputName: 'input.md', outputName: 'output.html' };

  it('asks for a whole page and no line breaking for text outputs', () => {
    expect(pandocArgs(base)).toEqual(['--from', 'markdown', '--to', 'html', '--standalone', '--wrap=none', '--output', 'output.html', 'input.md']);
  });

  it('adds neither flag for a format that is always a whole file or binary', () => {
    expect(pandocArgs({ ...base, to: 'docx', outputName: 'output.docx' })).toEqual(['--from', 'markdown', '--to', 'docx', '--output', 'output.docx', 'input.md']);
  });

  it('leaves them out when the user did', () => {
    expect(pandocArgs({ ...base, standalone: false, noWrap: false })).toEqual(['--from', 'markdown', '--to', 'html', '--output', 'output.html', 'input.md']);
  });
});

describe('convertWithPandoc', () => {
  const run: PandocRunner = async (job) => {
    calls.jobs.push(job);
    return calls.result as never;
  };
  const options = { from: 'auto', to: 'epub3', standalone: true, noWrap: true };

  it('hands pandoc plain file names and names the result after the original', async () => {
    const out = await convertWithPandoc(md(), options, run);
    expect(calls.jobs[0]).toMatchObject({ args: ['--from', 'markdown', '--to', 'epub3', '--output', 'output.epub', 'input.md'], input: { name: 'input.md' }, outputName: 'output.epub' });
    expect(out.name).toBe('My Notes.epub');
    expect(out.type).toBe('application/epub+zip');
    expect(new Uint8Array(await out.arrayBuffer())).toEqual(new Uint8Array([104, 105]));
  });

  it('needs a format when the extension says none', async () => {
    await expect(convertWithPandoc(new File(['x'], 'data.xyz'), options, run)).rejects.toThrow(UnknownFormatError);
    expect(calls.jobs).toEqual([]);
  });

  it('reports what pandoc printed when it fails', async () => {
    calls.result = { code: 64, stderr: 'Error at line 3', output: null };
    await expect(convertWithPandoc(md(), options, run)).rejects.toThrow(new PandocError('Error at line 3'));
  });
});

describe('the pandoc-converter tool', () => {
  it('turns every kind of failure into an error the screen can explain', async () => {
    await import('./index');
    const config = vkToolConfigs().find((c) => c.id === 'pandoc-converter')!;
    const ctx = { signal: new AbortController().signal, progress: () => {} };
    const go = (file: File, opts = {}) => config.run({ id: 'x', file }, { ...optionDefaults(config), ...opts }, ctx);

    expect(await go(md())).toMatchObject({ status: 'ok', name: 'My Notes.docx' });
    expect(await go(new File(['x'], 'a.xyz'))).toMatchObject({ status: 'error', error: { code: 'unknown-format' } });
    calls.result = { code: 1, stderr: 'boom', output: null };
    expect(await go(md())).toMatchObject({ status: 'error', error: { code: 'convert-failed', details: 'boom' } });
    calls.result = new PandocEngineError('no worker');
    expect(await go(md())).toMatchObject({ status: 'error', error: { code: 'engine-failed' } });
  });
});
