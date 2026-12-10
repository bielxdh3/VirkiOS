import { describe, expect, it } from 'vitest';
import config from '../vite.config.ts?raw';

// Found in the browser: with transformers.js pre-bundled by the development server, the `?url` import of the ONNX
// runtime module (`utils/transformers-env.ts`) came out as the module's source text, so no model could start ("no
// available backend found") in the upscaler, the translator or background removal. Leaving the package out of the
// pre-bundling fixes it. The bundling itself can only be seen in a browser, where a model now downloads and runs.
describe('vite config', () => {
  it('leaves transformers.js out of the dev server pre-bundling', () => {
    expect(config).toMatch(/exclude:\s*\[[^\]]*'@huggingface\/transformers'/);
  });
});
