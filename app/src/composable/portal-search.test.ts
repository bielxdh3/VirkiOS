import { beforeAll, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import enMessages from '../../locales/en.yml';
import ptMessages from '../../locales/pt.yml';
import { tools } from '@/tools';
import { useFlexSearch } from './flexSearch';

// Direct test of the portal search: the same FlexSearch setup as the command palette and the
// home console (name x2, description, keywords, category), fed with the real tool list and the
// real pt / en titles and descriptions.
// The yml plugin precompiles messages to vue-i18n ASTs: the plain text is in loc.source.
type Message = string | { loc?: { source?: string } } | undefined;
type Messages = { tools: Record<string, { title?: Message; description?: Message }> };
const text = (message: Message): string | undefined => (typeof message === 'string' ? message : message?.loc?.source);
const en = enMessages as unknown as Messages;
const pt = ptMessages as unknown as Messages;

function optionsFor(messages: Messages) {
  return tools.map((tool) => {
    // tool.name was translated in whatever locale the test process started with: find its key via en or pt.
    const key = Object.keys(en.tools).find(
      (k) => text(en.tools[k]?.title) === tool.name || text(pt.tools[k]?.title) === tool.name,
    );
    const entry = key ? (messages.tools[key] ?? en.tools[key]) : undefined;
    return {
      path: tool.path,
      name: text(entry?.title) ?? tool.name,
      description: text(entry?.description) ?? tool.description,
      keywords: tool.keywords,
      category: tool.category,
    };
  });
}

async function searcher(messages: Messages, readyQuery: string, readyPath: string) {
  const query = ref('');
  const { searchResult } = useFlexSearch({
    search: query,
    data: optionsFor(messages),
    options: { keys: [{ name: 'name', weight: 2 }, 'description', 'keywords', 'category'] },
  });
  // Indexing is chunked through requestAnimationFrame; wait for a known indexed record instead
  // of assuming a fixed delay is enough on every runner.
  query.value = readyQuery;
  await vi.waitFor(() => expect(searchResult.value.map((option) => option.path)).toContain(readyPath));
  return async (text: string) => {
    query.value = text;
    await nextTick();
    return searchResult.value.map((option) => option.path);
  };
}

beforeAll(() => {
  globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as never;
});

describe('portal search (command palette / home console)', () => {
  it('finds tools by their English names, keywords and descriptions', async () => {
    const search = await searcher(en, 'json', '/json-prettify');
    expect(await search('json')).toContain('/json-prettify');
    expect(await search('base64')).toContain('/base64-string-converter');
    expect(await search('subnet')).toContain('/ipv4-subnet-calculator');
    expect(await search('uuid')).toContain('/uuid-generator');
    expect(await search('dns')).toContain('/dns-query');
  });

  it('finds tools by their Portuguese names and descriptions', async () => {
    const search = await searcher(pt, 'embeleza', '/json-prettify');
    expect(await search('embeleza')).toContain('/json-prettify');
    expect(await search('sub-rede')).toContain('/ipv4-subnet-calculator');
    expect(await search('gerador')).toContain('/uuid-generator');
    expect(await search('codificador')).toContain('/base64-string-converter');
    expect(await search('dns')).toContain('/dns-query');
  });

  it('is case-insensitive', async () => {
    const search = await searcher(en, 'json', '/json-prettify');
    expect(await search('JSON')).toEqual(await search('json'));
  });

  it('returns nothing for an empty or unmatched query', async () => {
    const search = await searcher(en, 'json', '/json-prettify');
    expect(await search('')).toEqual([]);
    expect(await search('zzzzqqqxxyy')).toEqual([]);
  });
});
