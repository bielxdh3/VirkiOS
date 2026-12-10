import { describe, expect, it } from 'vitest';
import { tools } from './index';

// Found in the browser: the router names each route after its tool, and a second route with the same name replaces the
// first. A native tool called "SVG to PDF" and BentoPDF's "SVG to PDF" collided, so /svg-to-pdf answered "page not found".
describe('tool names', () => {
  it('are unique, so no tool hides another one', () => {
    const seen = new Map<string, string>();
    const clashes: string[] = [];
    for (const tool of tools) {
      const earlier = seen.get(tool.name);
      if (earlier) {
        clashes.push(`${tool.name}: ${earlier} and ${tool.path}`);
      }
      seen.set(tool.name, tool.path);
    }
    expect(clashes).toEqual([]);
  });
});
