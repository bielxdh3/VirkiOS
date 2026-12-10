// One definition for the four office converters: they differ only in what they open and what they can save.
import type { Component } from 'vue';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import type { VkItemResult } from '@/virki/kit/job-runner';
import type { OfficeFormat } from './formats';
import { libreOfficeEngine } from './runner';
import {
  ConvertFailedError,
  EngineFailedError,
  LockedError,
  SameFormatError,
  UnknownFormatError,
  UnsupportedPairError,
  convertOffice,
} from './service';
import type { OfficeEngine } from './service';

export { defineOfficeTool, runOfficeItem };

/** Runs one file and answers the way the templates expect. The engine is a parameter so tests can use a fake one. */
async function runOfficeItem(
  input: { id: string; file?: File; password?: string },
  to: OfficeFormat,
  engine: OfficeEngine,
  signal?: AbortSignal,
): Promise<VkItemResult> {
  const { id, file, password } = input;
  try {
    const out = await convertOffice(file!, to, engine, { password, signal });
    return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
  }
  catch (error) {
    if (error instanceof LockedError) {
      return password ? { id, status: 'locked', error: { code: 'wrong-password' } } : { id, status: 'locked' };
    }
    const code = error instanceof UnknownFormatError
      ? 'unknown-format'
      : error instanceof SameFormatError
        ? 'same-format'
        : error instanceof UnsupportedPairError
          ? 'unsupported-pair'
          : error instanceof EngineFailedError
            ? 'engine-failed'
            : error instanceof ConvertFailedError ? 'convert-failed' : undefined;
    if (!code) {
      throw error;
    }
    return { id, status: 'error', error: { code, details: (error as Error).message } };
  }
}

function defineOfficeTool(config: {
  id: string;
  icon: Component;
  keywords: string[];
  /** File endings the tool opens, with the dot. */
  extensions: string[];
  /** What it can save as, the first one being the default. */
  outputs: OfficeFormat[];
  source: { original: string | null; license: 'MIT' | 'AGPL-3.0' | 'GPL-3.0' };
}) {
  return defineVkTool({
    id: config.id,
    template: 'arquivos',
    category: 'Converters',
    icon: config.icon,
    keywords: config.keywords,
    source: config.source,
    accept: { mime: [], ext: config.extensions },
    engine: 'libreoffice',
    capabilities: ['SharedArrayBuffer', 'WebAssembly'],
    options: [{ kind: 'select', key: 'to', values: config.outputs, default: config.outputs[0] }],
    errors: ['unknown-format', 'same-format', 'unsupported-pair', 'convert-failed', 'engine-failed'],
    run: ({ id, file, password }, opts, ctx) => runOfficeItem({ id, file, password }, String(opts.to) as OfficeFormat, libreOfficeEngine, ctx.signal),
  });
}
