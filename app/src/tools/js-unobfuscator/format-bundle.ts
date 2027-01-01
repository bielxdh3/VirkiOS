interface BundleModule {
  id: string;
  path: string;
  code: string;
}

interface BundleLike {
  type: string;
  entryId: string;
  modules: Map<string, BundleModule>;
}

export function formatBundle(bundle: unknown): string {
  if (!bundle || typeof bundle !== 'object') {
    return '';
  }
  const { type, entryId, modules } = bundle as BundleLike;
  if (!modules || typeof modules.values !== 'function') {
    return '';
  }
  return [
    `// ${type} bundle, entry: ${entryId}`,
    ...Array.from(modules.values(), (module) => `// ${module.path}\n${module.code}`),
  ].join('\n\n');
}