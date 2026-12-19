import { describe, expect, it } from 'vitest';
import { loadSubAppTools, subAppNavigationDenylist, type SubAppMenu } from './load';
import bentopdfMenu from './bentopdf.json';

const extras = { icon: {} as never, component: async () => ({}) as never };

const menu: SubAppMenu = {
  prefix: '/pdf/',
  tools: [
    { name: 'Merge PDF', description: 'Combine PDFs', path: '/pdf/merge-pdf', category: 'PDF', replaces: '/pdf-concat' },
    { name: 'Split PDF', path: '/pdf/split-pdf', category: 'PDF', keywords: ['split'] },
  ],
};

describe('loadSubAppTools', () => {
  it('turns each sub-app entry into a tool that opens the sub-app route', () => {
    const { tools } = loadSubAppTools([menu], extras);

    expect(tools.map((t) => t.path)).toEqual(['/pdf/merge-pdf', '/pdf/split-pdf']);
    expect(tools[0]).toMatchObject({ name: 'Merge PDF', category: 'PDF', externalUrl: '/pdf/merge-pdf', isNew: false });
    expect(tools[1]).toMatchObject({ description: '', keywords: ['split'] });
  });

  it('collects the native tools replaced by sub-app tools', () => {
    expect([...loadSubAppTools([menu], extras).replacedPaths]).toEqual(['/pdf-concat']);
  });

  it('keeps native PDF tools visible when BentoPDF duplicates redirect to them', () => {
    const duplicateRoutes = [
      ['/pdf/merge-pdf', '/pdf-concat'],
      ['/pdf/compress-pdf', '/pdf-compressor'],
      ['/pdf/linearize-pdf', '/pdf-linearize'],
      ['/pdf/validate-signature-pdf', '/pdf-signature-checker'],
    ];
    const { replacedPaths } = loadSubAppTools([bentopdfMenu], extras);

    for (const [subAppPath, nativePath] of duplicateRoutes) {
      expect(bentopdfMenu.tools.some((tool) => tool.path === subAppPath)).toBe(false);
      expect(replacedPaths.has(nativePath)).toBe(false);
    }
  });

  it('merges several sub-apps', () => {
    const other: SubAppMenu = { prefix: '/cyberchef/', tools: [{ name: 'CyberChef', path: '/cyberchef/', category: 'Dev' }] };

    expect(loadSubAppTools([menu, other], extras).tools).toHaveLength(3);
  });

  it('keeps showcase apps out of the tool list', () => {
    const app: SubAppMenu = { prefix: '/cyberchef/', showcase: true, tools: [{ name: 'CyberChef', description: 'Receitas', path: '/cyberchef/', category: 'Data' }] };
    const { tools, showcase } = loadSubAppTools([menu, app], extras);

    expect(tools.map((t) => t.path)).not.toContain('/cyberchef/');
    expect(showcase).toEqual([{ name: 'CyberChef', description: 'Receitas', url: '/cyberchef/' }]);
  });

  it('rejects paths outside the sub-app prefix and duplicates', () => {
    expect(() => loadSubAppTools([{ prefix: '/pdf/', tools: [{ name: 'x', path: '/other/x', category: 'PDF' }] }], extras)).toThrow(
      /outside the sub-app prefix/,
    );
    expect(() => loadSubAppTools([menu, menu], extras)).toThrow(/duplicated path/);
  });
});

describe('subAppNavigationDenylist', () => {
  const re = subAppNavigationDenylist('/pdf/');

  it('matches the sub-app home with and without the trailing slash, and its routes', () => {
    for (const path of ['/pdf', '/pdf/', '/pdf?lang=pt', '/pdf/merge-pdf']) {
      expect(re.test(path)).toBe(true);
    }
  });

  it('does not match native routes that only share the beginning', () => {
    for (const path of ['/pdf-concat', '/pdfx', '/', '/omni/pdf']) {
      expect(re.test(path)).toBe(false);
    }
  });
});
