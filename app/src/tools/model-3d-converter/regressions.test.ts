// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { EmptyModelError, ExternalFilesError, convertModel } from './service';

afterEach(() => {
  vi.unstubAllGlobals();
});

const stlCube = () => new File([new STLExporter().parse(new Mesh(new BoxGeometry(2, 2, 2), new MeshStandardMaterial()), { binary: true }) as unknown as BlobPart], 'cube.stl');

const GLTF_WITH_EXTERNAL = JSON.stringify({
  asset: { version: '2.0' },
  buffers: [{ uri: 'http://evil-qa.test/x.bin', byteLength: 4 }],
  images: [{ uri: 'http://evil-qa.test/t.png' }],
  scenes: [{ nodes: [] }],
  scene: 0,
});

/** A GLB whose JSON part is the given text. */
function glb(json: string): File {
  const text = new TextEncoder().encode(json);
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(0x20);
  padded.set(text);
  const out = new Uint8Array(12 + 8 + padded.length);
  const view = new DataView(out.buffer);
  out.set([0x67, 0x6C, 0x54, 0x46]); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, padded.length, true);
  view.setUint32(16, 0x4E4F534A, true); // "JSON"
  out.set(padded, 20);
  return new File([out], 'a.glb');
}

describe('model-3d-converter regressions (found in the security review and in review)', () => {
  it('never fetches the files a .gltf points at, and says it needs them', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () => new Response(new Uint8Array(4)));
    vi.stubGlobal('fetch', fetchSpy);
    await expect(convertModel(new File([GLTF_WITH_EXTERNAL], 'a.gltf'), 'stl')).rejects.toBeInstanceOf(ExternalFilesError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does the same for the JSON inside a .glb', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () => new Response(new Uint8Array(4)));
    vi.stubGlobal('fetch', fetchSpy);
    await expect(convertModel(glb(GLTF_WITH_EXTERNAL), 'stl')).rejects.toBeInstanceOf(ExternalFilesError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('writes a PLY without waiting for an animation frame (a hidden tab never gets one)', async () => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const out = await Promise.race([convertModel(stlCube(), 'ply'), new Promise<'stuck'>((resolve) => setTimeout(() => resolve('stuck'), 3000))]);
    expect(out).not.toBe('stuck');
    expect((out as File).name).toBe('cube.ply');
  });

  it('does not take a point cloud (a PLY without faces) for a mesh', async () => {
    const points = ['ply', 'format ascii 1.0', 'element vertex 6', 'property float x', 'property float y', 'property float z', 'end_header', ...Array.from({ length: 6 }, (_, i) => `${i} ${i} ${i}`)].join('\n');
    await expect(convertModel(new File([points], 'cloud.ply'), 'stl')).rejects.toBeInstanceOf(EmptyModelError);
  });

  it('does not take the lines of an OBJ for a mesh', async () => {
    const lines = 'v 0 0 0\nv 1 0 0\nv 1 1 0\nl 1 2 3\n';
    await expect(convertModel(new File([lines], 'wire.obj'), 'stl')).rejects.toBeInstanceOf(EmptyModelError);
  });
});
