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
  // Task 9
  '/omni/converters/video-to-gif': '/video-to-gif',
  '/omni/video/add-audio': '/video-add-audio',
  '/omni/video/change-speed': '/video-speed',
  '/omni/video/compress': '/video-compress',
  '/omni/video/flip': '/video-flip',
  '/omni/gif/change-speed': '/gif-speed',
  '/omni/gif/images-to-gif': '/images-to-gif',
  '/omni/video/loop': '/video-loop',
  '/omni/video/merge-video': '/merge-video',
  '/omni/video/resize': '/video-resize',
  '/omni/video/rotate': '/video-rotate',
  '/omni/video/trim': '/video-trim',
};

function migratePath(path: string): string {
  return Object.hasOwn(OMNI_MIGRATED, path) ? OMNI_MIGRATED[path] : path;
}

function withoutMigrated<T extends { path: string }>(tools: readonly T[]): T[] {
  return tools.filter((tool) => !Object.hasOwn(OMNI_MIGRATED, tool.path));
}
