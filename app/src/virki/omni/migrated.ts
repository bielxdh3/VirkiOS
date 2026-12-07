export { OMNI_MIGRATED, migratePath, withoutMigrated };

/**
 * OmniTools entries the Virki rebuilt as native tools: old address (exact) -> new address.
 * Each one leaves the sub-app menu, redirects in the router and in nginx (apps/omnitools/redirects.conf),
 * and is rewritten when read from favorites and recents.
 */
const OMNI_MIGRATED: Readonly<Record<string, string>> = {
  '/omni/string/reverse': '/reverse-text',
  // Task 4
  '/omni/string/censor': '/censor-words',
  '/omni/string/create-palindrome': '/create-palindrome',
  '/omni/string/email-extractor': '/email-extractor',
  '/omni/string/extract-substring': '/extract-substring',
  '/omni/string/hidden-character-detector': '/hidden-character-detector',
  '/omni/string/join': '/join-text',
  '/omni/string/palindrome': '/palindrome-checker',
  '/omni/string/randomize-case': '/randomize-case',
  '/omni/string/repeat': '/repeat-text',
  '/omni/string/rot13': '/rot13',
  '/omni/string/rotate': '/rotate-text',
  '/omni/string/split': '/split-text',
  '/omni/string/table-text-converter': '/table-text-converter',
  '/omni/string/truncate': '/truncate-text',
  // Task 11
  '/omni/image-generic/change-colors': '/image-change-colors',
  '/omni/image-generic/change-opacity': '/image-opacity',
  '/omni/image-generic/create-transparent': '/image-transparent',
  '/omni/video/crop-video': '/video-crop',
};

function migratePath(path: string): string {
  return Object.hasOwn(OMNI_MIGRATED, path) ? OMNI_MIGRATED[path] : path;
}

function withoutMigrated<T extends { path: string }>(tools: readonly T[]): T[] {
  return tools.filter((tool) => !Object.hasOwn(OMNI_MIGRATED, tool.path));
}
