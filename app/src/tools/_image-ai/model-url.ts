export { modelUrl };

function modelUrl(path: string, remoteHost: string): string {
  const base = new URL(remoteHost);
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`;
  base.search = '';
  base.hash = '';
  return new URL(path.replace(/^\/+/, ''), base).href;
}
