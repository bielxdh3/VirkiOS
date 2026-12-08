export { OMNI_MIGRATED, migratePath, withoutMigrated };

/**
 * OmniTools entries the Virki rebuilt as native tools: old address (exact) -> new address.
 * Each one leaves the sub-app menu, redirects in the router and in nginx (apps/omnitools/redirects.conf),
 * and is rewritten when read from favorites and recents.
 */
const OMNI_MIGRATED: Readonly<Record<string, string>> = {
  '/omni/string/reverse': '/reverse-text',
  // Task 7
  '/omni/number/arithmetic-sequence': '/arithmetic-sequence',
  '/omni/number/generate': '/number-generator',
  '/omni/number/number-to-words': '/number-to-words',
  '/omni/number/sum': '/sum-numbers',
  '/omni/time/check-leap-years': '/check-leap-years',
  '/omni/time/discord-timestamp': '/discord-timestamp',
  '/omni/time/truncate-clock-time': '/truncate-clock-time',
  // Task 6
  '/omni/csv/change-csv-separator': '/change-csv-separator',
  '/omni/csv/csv-to-tsv': '/csv-to-tsv',
  '/omni/csv/csv-rows-to-columns': '/csv-rows-to-columns',
  '/omni/csv/transpose-csv': '/transpose-csv',
  '/omni/csv/insert-csv-columns': '/insert-csv-columns',
  '/omni/csv/swap-csv-columns': '/swap-csv-columns',
  '/omni/csv/find-incomplete-csv-records': '/find-incomplete-csv-records',
  '/omni/csv/tsv-to-json': '/tsv-to-json',
  '/omni/csv/csv-to-xml': '/csv-to-data',
  '/omni/csv/csv-to-yaml': '/csv-to-data',
  // Task 5
  '/omni/list/duplicate': '/list-duplicates',
  '/omni/list/find-most-popular': '/list-most-popular',
  '/omni/list/chunk': '/list-chunk',
  '/omni/list/rotate': '/list-rotate',
  '/omni/list/shuffle': '/list-shuffle',
  '/omni/list/truncate': '/list-truncate',
  '/omni/list/unwrap': '/list-unwrap',
  '/omni/list/wrap': '/list-wrap',
  // Task 8
  '/omni/converters/audio-converter': '/audio-converter',
  '/omni/audio/change-speed': '/audio-speed',
  '/omni/audio/extract-audio': '/extract-audio',
  '/omni/audio/loop': '/audio-loop',
  '/omni/audio/merge-audio': '/merge-audio',
  '/omni/audio/trim': '/audio-trim',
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
  // Task 11
  '/omni/image-generic/change-colors': '/image-change-colors',
  '/omni/image-generic/change-opacity': '/image-opacity',
  '/omni/image-generic/create-transparent': '/image-transparent',
  '/omni/video/crop-video': '/video-crop',
  // Task 10
  '/omni/image-generic/compress': '/image-compress',
  '/omni/image-generic/rotate': '/image-rotate',
  '/omni/image-generic/split-to-pages': '/image-to-pdf-pages',
  '/omni/pdf/pdf-to-epub': '/pdf-to-epub',
};

function migratePath(path: string): string {
  return Object.hasOwn(OMNI_MIGRATED, path) ? OMNI_MIGRATED[path] : path;
}

function withoutMigrated<T extends { path: string }>(tools: readonly T[]): T[] {
  return tools.filter((tool) => !Object.hasOwn(OMNI_MIGRATED, tool.path));
}
