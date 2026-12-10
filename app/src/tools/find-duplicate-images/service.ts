// Follows SnapOtter's duplicate finder (apps/api/src/routes/tools/find-duplicates.ts, AGPL-3.0): a 128-bit difference
// hash per picture (64 bits across rows, 64 down columns) and a distance threshold from 0 (identical) to 20.
import { flattenOn, luminance, resizePixels } from '../_image-kit/pixels';
import type { Pixels } from '../_image-kit/pixels';

export { dHash, hashDistance, groupDuplicates, duplicatesReport };
export type { HashedImage, DuplicateGroup };

interface HashedImage {
  name: string;
  hash: string;
}
interface DuplicateGroup {
  names: string[];
  /** Largest distance between two members that were joined directly (0 = identical). */
  distance: number;
}

function grayGrid(src: Pixels, width: number, height: number): number[] {
  const small = resizePixels(flattenOn(src), width, height);
  const out: number[] = [];
  for (let i = 0; i < small.data.length; i += 4) {
    out.push(luminance(small.data[i], small.data[i + 1], small.data[i + 2]));
  }
  return out;
}

/** 128 characters of 0 and 1: left-vs-right brighter on a 9x8 grid, then top-vs-bottom on an 8x9 grid. */
function dHash(src: Pixels): string {
  const rows = grayGrid(src, 9, 8);
  const cols = grayGrid(src, 8, 9);
  let hash = '';
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      hash += rows[y * 9 + x] > rows[y * 9 + x + 1] ? '1' : '0';
    }
  }
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      hash += cols[y * 8 + x] > cols[(y + 1) * 8 + x] ? '1' : '0';
    }
  }
  return hash;
}

function hashDistance(a: string, b: string): number {
  let distance = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      distance++;
    }
  }
  return distance;
}

/** Groups pictures whose hashes are within `threshold` of each other (directly or through a chain). Groups of one are left out. */
function groupDuplicates(items: HashedImage[], threshold: number): DuplicateGroup[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const links: [number, number, number][] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const d = hashDistance(items[i].hash, items[j].hash);
      if (d <= threshold) {
        links.push([i, j, d]);
        parent[find(i)] = find(j);
      }
    }
  }
  const groups = new Map<number, { names: string[]; distance: number }>();
  items.forEach((item, i) => {
    const root = find(i);
    const group = groups.get(root) ?? { names: [], distance: 0 };
    group.names.push(item.name);
    groups.set(root, group);
  });
  for (const [i, , d] of links) {
    const group = groups.get(find(i))!;
    group.distance = Math.max(group.distance, d);
  }
  return [...groups.values()].filter((g) => g.names.length > 1);
}

/** The report written in the order the pictures were added. `skipped` are files that could not be opened. */
function duplicatesReport(groups: DuplicateGroup[], total: number, skipped: string[], labels: { group: (n: number) => string; none: string; skipped: string; checked: (n: number) => string }): string {
  const lines = [labels.checked(total - skipped.length)];
  if (groups.length === 0) {
    lines.push(labels.none);
  }
  groups.forEach((g, i) => {
    lines.push('', `${labels.group(i + 1)} (${g.distance === 0 ? '=' : `<= ${g.distance}`})`, ...g.names.map((n) => `  ${n}`));
  });
  if (skipped.length > 0) {
    lines.push('', labels.skipped, ...skipped.map((n) => `  ${n}`));
  }
  return lines.join('\n');
}
