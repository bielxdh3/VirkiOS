import type { Tool } from '@/tools/tools.types';

export { sourceLinks, ORIGINAL_BASE, VIRKI_BASE };

const ORIGINAL_BASE = 'https://github.com/sharevb/it-tools/tree/main/src/tools';
const VIRKI_BASE = 'https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools';

interface SourceLinks {
  /** null for tools created in Virki: there is no upstream code to show. */
  original: string | null;
  virki: string;
}

/** Where to read a tool's code. `folder` is the real directory under tools/ (set by tools/index.ts); it falls back to the route slug. */
function sourceLinks(tool: Pick<Tool, 'path' | 'source' | 'folder'>): SourceLinks {
  const slug = tool.folder ?? tool.path.split('/').filter(Boolean).pop() ?? '';
  const source = tool.source;
  return {
    original: source?.original === null ? null : (source?.original ?? `${ORIGINAL_BASE}/${slug}`),
    virki: source?.virki ?? `${VIRKI_BASE}/${slug}`,
  };
}
