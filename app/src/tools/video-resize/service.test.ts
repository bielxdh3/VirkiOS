// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

const run = (opts: Record<string, unknown> = {}) => runTool('video-resize', { file: media('clip.mp4') }, opts).result;

describe('video-resize', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await run();
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-vf', 'scale=480:-2', '-c:v', 'libx264', '-preset', 'medium', '-c:a', 'copy', 't2.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_480xauto.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it('preset mode takes the resolution and ignores the custom size', async () => {
    expect(await run({ resolution: '720', width: 100, maintainAspectRatio: false })).toMatchObject({ name: 'clip_720xauto.mp4' });
    expect(fake.exec[0][3]).toBe('scale=720:-2');
  });

  it('custom mode takes width and height', async () => {
    expect(await run({ mode: 'custom', width: 640, height: 200, maintainAspectRatio: false })).toMatchObject({ name: 'clip_640x200.mp4' });
    expect(await run({ mode: 'custom', width: 640, height: 200 })).toMatchObject({ name: 'clip_640xauto.mp4' });
    expect(fake.exec.map((a) => a[3])).toEqual(['scale=640:200,setsar=1', 'scale=640:-2']);
  });

  it('rounds an odd custom size to even, which libx264 needs', async () => {
    expect(await run({ mode: 'custom', width: 641, height: 201, maintainAspectRatio: false })).toMatchObject({ name: 'clip_642x202.mp4' });
    expect(await run({ mode: 'custom', width: 1, height: 1, maintainAspectRatio: false })).toMatchObject({ name: 'clip_2x2.mp4' });
    expect(fake.exec.map((a) => a[3])).toEqual(['scale=642:202,setsar=1', 'scale=2:2,setsar=1']);
  });
});
