// @vitest-environment jsdom
// Leva 2, Task 4 (text tools, "string" batch): what holds for the whole batch.
import { describe, expect, it } from 'vitest';
import { subAppTools } from '@/external-tools';
import { tools } from '@/tools';
import { vkToolConfigs } from '../kit/define-vk-tool';
import { OMNI_MIGRATED } from './migrated';

const BATCH: Record<string, string> = {
  '/omni/string/censor': 'censor-words',
  '/omni/string/create-palindrome': 'create-palindrome',
  '/omni/string/email-extractor': 'email-extractor',
  '/omni/string/extract-substring': 'extract-substring',
  '/omni/string/hidden-character-detector': 'hidden-character-detector',
  '/omni/string/join': 'join-text',
  '/omni/string/palindrome': 'palindrome-checker',
  '/omni/string/randomize-case': 'randomize-case',
  '/omni/string/repeat': 'repeat-text',
  '/omni/string/rot13': 'rot13',
  '/omni/string/rotate': 'rotate-text',
  '/omni/string/split': 'split-text',
  '/omni/string/table-text-converter': 'table-text-converter',
  '/omni/string/truncate': 'truncate-text',
};
const ctx = { signal: new AbortController().signal, progress: () => {} };

describe('Task 4 batch', () => {
  it('every old address was a sub-app entry and now maps to its tool', () => {
    for (const [old, id] of Object.entries(BATCH)) {
      expect(subAppTools.map((tool) => tool.path)).toContain(old);
      expect(OMNI_MIGRATED[old]).toBe(`/${id}`);
      expect(tools.map((tool) => tool.path)).toContain(`/${id}`);
      expect(tools.map((tool) => tool.path)).not.toContain(old);
    }
  });

  it.each(Object.values(BATCH))('%s gives an empty result, and no error, for blank text', async (id) => {
    const config = vkToolConfigs().find((c) => c.id === id)!;
    const defaults = Object.fromEntries(config.options.map((o) => [o.key, o.default]));
    // The second set reaches the code paths that fail on short text.
    const strict = { ...defaults, wordsToCensor: 'a', censorSymbol: 'x', splitSeparatorType: 'chunks', splitOperatorType: 'regex', regexValue: '(', start: 0 };
    for (const opts of [defaults, strict]) {
      for (const text of ['', '   ', ' \n\t \n']) {
        expect(await config.run({ id: 'texto', text }, opts, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
      }
    }
  });
});
