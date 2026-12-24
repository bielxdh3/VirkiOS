// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { transcribe } from './whisper';

const transcribeMock = vi.hoisted(() => vi.fn<typeof transcribe>());

vi.mock('./whisper', () => ({
  ModelDownloadError: class ModelDownloadError extends Error {},
  transcribe: transcribeMock,
}));

import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import './index';

const tool = vkToolConfigs().find((candidate) => candidate.id === 'auto-subtitles')!;

const file = new File(['lane-a speech fixture'], 'lane-a-speech.wav', { type: 'audio/wav' });
const segments = [{ start: 1.25, end: 2.5, text: 'Lane A says hello' }];
const expected = {
  srt: '\uFEFF1\r\n00:00:01,250 --> 00:00:02,500\r\nLane A says hello\r\n',
  vtt: 'WEBVTT\n\n00:00:01.250 --> 00:00:02.500\nLane A says hello\n',
};

beforeEach(() => {
  transcribeMock.mockReset();
  transcribeMock.mockResolvedValue(segments);
});

describe('auto-subtitles tool output', () => {
  for (const model of ['tiny', 'base'] as const) {
    for (const language of ['auto', 'pt', 'en', 'es', 'fr', 'de', 'it'] as const) {
      for (const format of ['srt', 'vtt'] as const) {
        it(`${model}/${language} writes the exact ${format.toUpperCase()} cue`, async () => {
          const result = await tool.run(
            { id: 'lane-a', file },
            { model, language, format },
            { signal: new AbortController().signal, progress: vi.fn<() => void>() },
          );

          expect(transcribeMock).toHaveBeenCalledWith(file, {
            model,
            language,
            onModelProgress: expect.any(Function),
          });
          expect(result).toMatchObject({
            id: 'lane-a',
            status: 'ok',
            name: `lane-a-speech.${format}`,
            blob: expect.objectContaining({ type: format === 'srt' ? 'application/x-subrip' : 'text/vtt' }),
          });
          if (format === 'srt') {
            const bytes = new Uint8Array(await result.blob!.arrayBuffer());
            expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
            expect(new TextDecoder().decode(bytes.slice(3))).toBe(expected.srt.slice(1));
          }
          else {
            expect(await result.blob!.text()).toBe(expected.vtt);
          }
        });
      }
    }
  }
});
