export { formatBytes, percentSaved };

/** "2,4 MB", "310 KB"; the number follows the locale. */
function formatBytes(bytes: number, locale?: string): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toLocaleString(locale, { maximumFractionDigits: 1 })} MB`;
  }
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb.toLocaleString(locale)} KB`;
}

/** How much smaller, as a whole percentage (never negative). */
function percentSaved(before: number, after: number): number {
  return before > 0 ? Math.max(0, Math.round((1 - after / before) * 100)) : 0;
}
