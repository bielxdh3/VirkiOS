export { OMNI_MIGRATED, migratePath, withoutMigrated };

/**
 * OmniTools entries the Virki rebuilt as native tools: old address (exact) -> new address.
 * Each one leaves the sub-app menu, redirects in the router and in nginx (apps/omnitools/redirects.conf),
 * and is rewritten when read from favorites and recents.
 */
const OMNI_MIGRATED: Readonly<Record<string, string>> = {
  '/omni/string/reverse': '/reverse-text',
  // Task 5
  '/omni/list/duplicate': '/list-duplicates',
  '/omni/list/find-most-popular': '/list-most-popular',
  '/omni/list/chunk': '/list-chunk',
  '/omni/list/rotate': '/list-rotate',
  '/omni/list/shuffle': '/list-shuffle',
  '/omni/list/truncate': '/list-truncate',
  '/omni/list/unwrap': '/list-unwrap',
  '/omni/list/wrap': '/list-wrap',
};

function migratePath(path: string): string {
  return Object.hasOwn(OMNI_MIGRATED, path) ? OMNI_MIGRATED[path] : path;
}

function withoutMigrated<T extends { path: string }>(tools: readonly T[]): T[] {
  return tools.filter((tool) => !Object.hasOwn(OMNI_MIGRATED, tool.path));
}
