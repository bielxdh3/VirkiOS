import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { SUBTITLE_ENCODINGS } from '../_media-b/subtitle-decode';
import './index';

const tool = vkToolConfigs().find((candidate) => candidate.id === 'convert-subtitles')!;

const source = '1\n00:00:01,000 --> 00:00:02,000\nLane A cue\n';
const expected = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nLane A cue\n';
const context = { signal: new AbortController().signal, progress: () => {} };

describe('convert-subtitles tool output', () => {
  it.each(SUBTITLE_ENCODINGS)('parses an ASCII SRT under the %s encoding option', async (encoding) => {
    const file = new File([new TextEncoder().encode(source)], 'lane-a-cues.srt', { type: 'text/plain' });
    const result = await tool.run({ id: 'lane-a', file }, { format: 'vtt', encoding }, context);

    expect(result).toMatchObject({ id: 'lane-a', status: 'ok', name: 'lane-a-cues.vtt' });
    expect(result.blob?.type).toBe('text/vtt');
    expect(await result.blob!.text()).toBe(expected);
  });

  it('decodes a Windows-1252 accent before writing the exact WebVTT text', async () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('1\n00:00:01,000 --> 00:00:02,000\nCafe'),
      0xe9,
      0x0a,
    ]);
    const file = new File([bytes], 'lane-a-accent.srt', { type: 'text/plain' });
    const result = await tool.run({ id: 'lane-a', file }, { format: 'vtt', encoding: 'windows-1252' }, context);

    expect(await result.blob!.text()).toBe('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nCafé\n');
  });
});
