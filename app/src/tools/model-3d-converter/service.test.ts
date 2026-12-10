// @vitest-environment jsdom
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { describe, expect, it } from 'vitest';
import { EmptyModelError, FORMATS, UnreadableModelError, convertModel, formatOf } from './service';
import type { Model3dFormat } from './service';

// A cube of side 2 centred on the origin: 12 triangles, volume 8.
const cube = () => new Mesh(new BoxGeometry(2, 2, 2), new MeshStandardMaterial());
const objCube = () => new File([new OBJExporter().parse(cube())], 'cube.obj');
const stlCube = () => new File([new STLExporter().parse(cube(), { binary: true }) as unknown as BlobPart], 'cube.stl');

/** Triangle count and bounding size of a model file, read back with the matching loader. */
async function measure(file: File) {
  const format = formatOf(file.name)!;
  let geometry;
  if (format === 'stl') {
    geometry = new STLLoader().parse(await file.arrayBuffer());
  }
  else if (format === 'obj') {
    geometry = (new OBJLoader().parse(await file.text()).children[0] as Mesh).geometry;
  }
  else {
    return null;
  }
  geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new (await import('three')).Vector3());
  return { triangles: (geometry.index?.count ?? geometry.getAttribute('position').count) / 3, size: [size.x, size.y, size.z] };
}

describe('formatOf', () => {
  it('knows the five formats by extension', () => {
    expect(FORMATS.map((f) => formatOf(`a.${f.toUpperCase()}`))).toEqual(FORMATS);
    expect(formatOf('a.fbx')).toBeNull();
  });
});

describe('convertModel', () => {
  it('turns an OBJ cube into STL and back, keeping 12 triangles and the size', async () => {
    const stl = (await convertModel(objCube(), 'stl')) as File;
    expect(stl.name).toBe('cube.stl');
    expect(await measure(stl)).toEqual({ triangles: 12, size: [2, 2, 2] });
    const obj = (await convertModel(stl, 'obj')) as File;
    expect(await measure(obj)).toMatchObject({ triangles: 12, size: [2, 2, 2] });
  });

  it('makes a GLB with the right header and reads it again', async () => {
    const glb = (await convertModel(stlCube(), 'glb')) as File;
    const bytes = new Uint8Array(await glb.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('glTF');
    const back = (await convertModel(glb, 'stl')) as File;
    expect(await measure(back)).toEqual({ triangles: 12, size: [2, 2, 2] });
  });

  it('makes a GLTF that is JSON, and a PLY that reads back', async () => {
    const gltf = (await convertModel(stlCube(), 'gltf')) as File;
    const json = JSON.parse(await gltf.text());
    expect(json.asset.version).toBe('2.0');
    expect(json.meshes).toHaveLength(1);
    const ply = (await convertModel(stlCube(), 'ply')) as File;
    expect(new TextDecoder().decode(new Uint8Array(await ply.arrayBuffer()).slice(0, 3))).toBe('ply');
    const stl = (await convertModel(ply, 'stl')) as File;
    expect(await measure(stl)).toEqual({ triangles: 12, size: [2, 2, 2] });
  });

  it('says so when the file already is in the chosen format', async () => {
    expect(await convertModel(stlCube(), 'stl')).toBe('same');
  });

  it('refuses unknown, broken and empty files', async () => {
    await expect(convertModel(new File(['x'], 'a.fbx'), 'stl')).rejects.toBeInstanceOf(UnreadableModelError);
    await expect(convertModel(new File(['not gltf'], 'a.gltf'), 'stl')).rejects.toBeInstanceOf(UnreadableModelError);
    await expect(convertModel(new File(['# nothing here\n'], 'a.obj'), 'stl')).rejects.toBeInstanceOf(EmptyModelError);
  });
});

// Keeps the format list honest if a format is added without a test.
it('covers every format', () => {
  const tested: Model3dFormat[] = ['obj', 'stl', 'glb', 'gltf', 'ply'];
  expect([...tested].sort()).toEqual([...FORMATS].sort());
});
