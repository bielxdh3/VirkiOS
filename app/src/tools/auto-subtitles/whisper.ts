// Browser adapter: decodes the audio and runs Whisper (transformers.js, ONNX in WebAssembly) on the device. The model
// is downloaded once from the Hugging Face Hub (or the mirror in tools-settings.json) and kept in the browser cache.
import { normalizeSegments, type Segment, type WhisperChunk } from './subtitles';

export type WhisperModel = 'tiny' | 'base';

export async function decodeAudio(file: File): Promise<Float32Array> {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const channel = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++) {
        mono[i] += channel[i] / buffer.numberOfChannels;
      }
    }
    return mono;
  }
  finally {
    await context.close();
  }
}

type Recognizer = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ chunks?: WhisperChunk[] }>;
const recognizers = new Map<WhisperModel, Promise<Recognizer>>();

export async function transcribe(
  file: File,
  { model, language, onModelProgress }: { model: WhisperModel; language: string; onModelProgress?: (fraction: number) => void },
): Promise<Segment[]> {
  const audio = await decodeAudio(file);
  if (!recognizers.has(model)) {
    recognizers.set(model, (async () => {
      await import('@/utils/transformers-env');
      const { pipeline } = await import('@huggingface/transformers');
      return (await pipeline('automatic-speech-recognition', `Xenova/whisper-${model}`, {
        progress_callback: (p: { status?: string; progress?: number }) => {
          if (p.status === 'progress' && typeof p.progress === 'number') {
            onModelProgress?.(p.progress / 100);
          }
        },
      })) as unknown as Recognizer;
    })());
  }
  const recognize = await recognizers.get(model)!.catch((error) => {
    recognizers.delete(model);
    throw error;
  });
  const result = await recognize(audio, {
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
    task: 'transcribe',
    ...(language === 'auto' ? {} : { language }),
  });
  return normalizeSegments(result.chunks ?? [], audio.length / 16000);
}
