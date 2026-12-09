// 3D model conversion between OBJ, STL, GLTF/GLB and PLY with the three.js loaders and exporters (MIT,
// https://github.com/mrdoob/three.js). Geometry and colours are kept; materials are simplified by the formats themselves.
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { PLYExporter } from 'three/examples/jsm/exporters/PLYExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

export type Model3dFormat = 'obj' | 'stl' | 'gltf' | 'glb' | 'ply';
export const FORMATS: Model3dFormat[] = ['obj', 'stl', 'gltf', 'glb', 'ply'];

export class UnreadableModelError extends Error {
  constructor(cause?: unknown) {
    super('unreadable model', { cause });
    this.name = 'UnreadableModelError';
  }
}

export class EmptyModelError extends Error {
  constructor() {
    super('empty model');
    this.name = 'EmptyModelError';
  }
}

export function formatOf(fileName: string): Model3dFormat | null {
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1].toLowerCase();
  return FORMATS.find((f) => f === ext) ?? null;
}

const meshOf = (geometry: BufferGeometry) => {
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  return new Mesh(geometry, new MeshStandardMaterial({ vertexColors: Boolean(geometry.getAttribute('color')) }));
};

async function load(file: File, format: Model3dFormat): Promise<Object3D> {
  const wrap = (object: Object3D) => object;
  switch (format) {
    case 'obj':
      return wrap(new OBJLoader().parse(await file.text()));
    case 'stl':
      return new Group().add(meshOf(new STLLoader().parse(await file.arrayBuffer())));
    case 'ply':
      return new Group().add(meshOf(new PLYLoader().parse(await file.arrayBuffer())));
    default: {
      const data = format === 'glb' ? await file.arrayBuffer() : await file.text();
      const gltf = await new GLTFLoader().parseAsync(data, '');
      return gltf.scene;
    }
  }
}

function countTriangles(root: Object3D): number {
  let triangles = 0;
  root.traverse((node) => {
    const geometry = (node as Mesh).geometry as BufferGeometry | undefined;
    if (geometry?.getAttribute('position')) {
      triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    }
  });
  return triangles;
}

const MIME: Record<Model3dFormat, string> = {
  obj: 'text/plain',
  stl: 'model/stl',
  gltf: 'model/gltf+json',
  glb: 'model/gltf-binary',
  ply: 'text/plain',
};

/** Returns the converted model, or `'same'` when the file already is in the chosen format. */
export async function convertModel(file: File, target: Model3dFormat): Promise<File | 'same'> {
  const from = formatOf(file.name);
  if (!from) {
    throw new UnreadableModelError();
  }
  if (from === target) {
    return 'same';
  }
  let scene: Object3D;
  try {
    scene = await load(file, from);
  }
  catch (error) {
    throw new UnreadableModelError(error);
  }
  if (countTriangles(scene) === 0) {
    throw new EmptyModelError();
  }
  scene.updateMatrixWorld(true);
  let data: BlobPart;
  switch (target) {
    case 'obj':
      data = new OBJExporter().parse(scene);
      break;
    case 'stl':
      data = new STLExporter().parse(scene, { binary: true }) as unknown as BlobPart;
      break;
    case 'ply':
      data = await new Promise<BlobPart>((resolve, reject) => {
        const done = new PLYExporter().parse(scene, (result) => resolve(result as BlobPart), { binary: true });
        if (done === null) {
          reject(new EmptyModelError());
        }
      });
      break;
    default: {
      const result = await new GLTFExporter().parseAsync(scene, { binary: target === 'glb' });
      data = result instanceof ArrayBuffer ? result : JSON.stringify(result);
    }
  }
  const base = file.name.replace(/\.[^.]+$/, '');
  return new File([data], `${base}.${target}`, { type: MIME[target] });
}
