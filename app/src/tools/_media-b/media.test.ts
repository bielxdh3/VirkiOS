import { describe, expect, it } from 'vitest';
import { audioPlan, extOf, hexColor, parseProbe, seconds, videoFilter, videoPlan } from './media';
import { probeOf } from './fake';

describe('parseProbe', () => {
  it('reads the audio, video and length of a file', () => {
    const info = parseProbe(probeOf({ duration: 12.5, video: { width: 640, height: 360, fps: '30000/1001' }, audio: { sampleRate: 48000, channels: 1, bits: 24 }, tags: { Title: 'Song' } }));
    expect(info.durationS).toBe(12.5);
    expect(info.video).toMatchObject({ width: 640, height: 360 });
    expect(info.video!.fps).toBeCloseTo(29.97, 2);
    expect(info.audio).toMatchObject({ sampleRate: 48000, channels: 1, bits: 24 });
    expect(info.tags).toEqual({ title: 'Song' });
  });

  it('does not take a cover picture for the video of an audio file', () => {
    const json = probeOf({ video: { width: 500, height: 500 } }) as { streams: { disposition?: unknown }[] };
    json.streams[0].disposition = { attached_pic: 1 };
    expect(parseProbe(json).video).toBeUndefined();
  });

  it('counts subtitle tracks and survives a file with no length', () => {
    const info = parseProbe(probeOf({ duration: null, audio: false, video: {}, subtitles: 2 }));
    expect(info.subtitles).toHaveLength(2);
    expect(info.durationS).toBeNull();
    expect(info.audio).toBeUndefined();
  });
});

describe('plans', () => {
  it('writes the same audio format back and falls back to MP3', () => {
    expect(audioPlan('a.ogg')).toMatchObject({ ext: '.ogg', args: ['-c:a', 'libvorbis', '-q:a', '6'] });
    expect(audioPlan('a.wav', { bits: 24 }).args).toEqual(['-c:a', 'pcm_s24le']);
    expect(audioPlan('a.m4a').ext).toBe('.m4a');
    expect(audioPlan('a.wma')).toMatchObject({ ext: '.mp3', mime: 'audio/mpeg' });
  });

  it('keeps MP4, MOV, MKV and WebM and turns every other container into MP4', () => {
    expect(videoPlan('a.webm').ext).toBe('.webm');
    expect(videoPlan('a.MKV').ext).toBe('.mkv');
    expect(videoPlan('a.mov').ext).toBe('.mov');
    expect(videoPlan('a.avi')).toMatchObject({ ext: '.mp4', mime: 'video/mp4' });
    expect(videoPlan('a.mp4').video).toContain('libx264');
  });
});

describe('small helpers', () => {
  it('formats numbers, colours and extensions for ffmpeg', () => {
    expect(seconds(1.5)).toBe('1.5');
    expect(seconds(2)).toBe('2');
    expect(seconds(0)).toBe('0');
    expect(hexColor('#FF8800', '#000000')).toBe('0xFF8800');
    expect(hexColor('red', '#000000')).toBe('0x000000');
    expect(extOf('My.Song.MP3')).toBe('.mp3');
    expect(extOf('noext')).toBe('');
    expect(videoFilter('scale=10:10')).toBe('scale=10:10,crop=trunc(iw/2)*2:trunc(ih/2)*2');
  });
});
