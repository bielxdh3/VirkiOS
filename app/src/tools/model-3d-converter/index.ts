import Cube from '~icons/tabler/cube';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { EmptyModelError, ExternalFilesError, FORMATS, UnreadableModelError, convertModel } from './service';
import type { Model3dFormat } from './service';

export const tool = defineVkTool({
  id: 'model-3d-converter',
  template: 'arquivos',
  category: 'Development',
  icon: Cube,
  keywords: ['3d', 'model', 'modelo', 'obj', 'stl', 'gltf', 'glb', 'ply', 'mesh', 'print', 'impressao', 'convert', 'converter'],
  source: { original: 'https://github.com/mrdoob/three.js/tree/dev/examples/jsm', license: 'GPL-3.0' },
  accept: { mime: ['model/obj', 'model/stl', 'model/gltf+json', 'model/gltf-binary'], ext: FORMATS.map((f) => `.${f}`) },
  options: [{ kind: 'segmented', key: 'outputFormat', values: FORMATS, default: 'glb' }],
  errors: ['unreadable', 'empty', 'external-files'],
  run: async ({ id, file }, opts) => {
    try {
      const out = await convertModel(file!, opts.outputFormat as Model3dFormat);
      return out === 'same' ? { id, status: 'same', blob: file, name: file!.name } : { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof ExternalFilesError) {
        return { id, status: 'error', error: { code: 'external-files' } };
      }
      if (error instanceof EmptyModelError) {
        return { id, status: 'error', error: { code: 'empty' } };
      }
      if (error instanceof UnreadableModelError) {
        return { id, status: 'error', error: { code: 'unreadable', details: String(error.cause) } };
      }
      throw error;
    }
  },
});
