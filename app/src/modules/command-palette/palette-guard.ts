// On the Virki home the command field owns Ctrl K, so the palette stays closed there.
export function canOpenPalette(routeName: unknown): boolean {
  return routeName !== 'home';
}
