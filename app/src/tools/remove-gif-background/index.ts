import PhotoOff from '~icons/tabler/photo-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { fetchFile, mediaError, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { baseName, mediaFile, MEDIA_ERRORS } from '../_omni-utils/video-run';
import { execEveryInput } from '../_omni-utils/video-checks';
import { writePixels } from '../_image-gaps/raster';
import { binarizeAlpha, decodeGif, frameRate, gifArgs, MAX_FRAMES } from './service';

class TooManyFrames extends Error {}

export const tool = defineVkTool({
  id: 'remove-gif-background',
  template: 'arquivos',
  category: 'Video',
  icon: PhotoOff,
  keywords: ['gif', 'background', 'transparent', 'remove', 'sticker', 'fundo', 'transparente', 'remover fundo', 'figurinha'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/remove-gif-background.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/gif'], ext: ['.gif'] },
  preview: 'image',
  engine: 'ffmpeg',
  errors: [...MEDIA_ERRORS, 'too-many-frames', 'model-failed'],
  options: [],
  run: async (input, _opts, ctx) => {
    const file = input.file!;
    try {
      const out = await runFFmpegTask(async ({ ffmpeg, tempFile }) => {
        const { frames } = decodeGif(await fetchFile(file));
        if (frames.length > MAX_FRAMES) {
          throw new TooManyFrames();
        }
        const { cutOut } = await import('../_image-gaps/cut-out');
        const outputName = tempFile('.gif');
        const prefix = outputName.replace(/\.gif$/, '');
        for (const [i, frame] of frames.entries()) {
          if (ctx.signal.aborted) {
            throw new DOMException('Aborted', 'AbortError');
          }
          const cut = binarizeAlpha(await cutOut(frame.pixels, (fraction) => ctx.progress(fraction * 0.1)));
          const png = new Uint8Array(await (await writePixels(cut, 'image/png')).arrayBuffer());
          await ffmpeg.writeFile(`${prefix}-f${String(i + 1).padStart(5, '0')}.png`, png);
          ctx.progress(0.1 + (0.8 * (i + 1)) / frames.length);
        }
        await execEveryInput(ffmpeg, gifArgs(`${prefix}-f%05d.png`, outputName, frameRate(frames.map((f) => f.delay))));
        return mediaFile(await ffmpeg.readFile(outputName), `${baseName(file)}-no-background.gif`, 'image/gif');
      }, ctx);
      return { id: input.id, status: 'ok', blob: out, name: out.name, bytesBefore: file.size, bytesAfter: out.size };
    }
    catch (error) {
      if (error instanceof TooManyFrames) {
        return { id: input.id, status: 'error', error: { code: 'too-many-frames' } };
      }
      const media = mediaError(error);
      return { id: input.id, status: 'error', error: media.code === 'media-failed' ? { code: 'model-failed', details: media.details } : media };
    }
  },
});
