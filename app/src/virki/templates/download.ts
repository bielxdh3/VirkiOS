export { downloadBlob, zipBlobs };

/** Saves a blob through a temporary link. The address is released by a timer, not an event. */
function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One .zip with every entry; repeated names get " (2)", " (3)"... */
async function zipBlobs(entries: { name: string; blob: Blob }[]): Promise<Blob> {
  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  const used = new Map<string, number>();
  for (const { name, blob } of entries) {
    const n = used.get(name) ?? 0;
    used.set(name, n + 1);
    const dot = name.lastIndexOf('.');
    const unique = n === 0 ? name : dot > 0 ? `${name.slice(0, dot)} (${n + 1})${name.slice(dot)}` : `${name} (${n + 1})`;
    files[unique] = new Uint8Array(await blob.arrayBuffer());
  }
  return new Blob([zipSync(files) as BlobPart], { type: 'application/zip' });
}
