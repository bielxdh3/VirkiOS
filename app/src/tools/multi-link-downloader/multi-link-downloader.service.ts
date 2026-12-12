import { postServerApiBlob } from '../_server-api/server-api';

export async function downloadLinks(links: string): Promise<void> {
  const urls = links
    .split('\n')
    .map((link) => link.trim())
    .filter(Boolean);
  const { blob, fileName } = await postServerApiBlob('downloads', { urls });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName ?? (urls.length > 1 ? 'downloaded_files.zip' : 'downloaded_file');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}
