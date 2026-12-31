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

export type Recognizer = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ chunks?: WhisperChunk[] }>;

/** Loading the speech model failed (no internet, a blocked address): the only error that is about the connection. */
export class ModelDownloadError extends Error {
  constructor(cause: unknown) {
    super('model download failed', { cause });
    this.name = 'ModelDownloadError';
  }
}

type RecognizerFactory = (model: WhisperModel, onProgress?: (fraction: number) => void) => Promise<Recognizer>;

const transformersFactory: RecognizerFactory = async (model, onProgress) => {
  await import('@/utils/transformers-env');
  const { pipeline } = await import('@huggingface/transformers');
  return (await pipeline('automatic-speech-recognition', `Xenova/whisper-${model}`, {
    progress_callback: (p: { status?: string; progress?: number }) => {
      if (p.status === 'progress' && typeof p.progress === 'number') {
        onProgress?.(p.progress / 100);
      }
    },
  })) as unknown as Recognizer;
};

const recognizers = new Map<WhisperModel, Promise<Recognizer>>();

/** The model is loaded once and kept; a failed load is forgotten, so the next file tries again. */
export function loadRecognizer(model: WhisperModel, onProgress?: (fraction: number) => void, factory: RecognizerFactory = transformersFactory): Promise<Recognizer> {
  if (!recognizers.has(model)) {
    recognizers.set(model, factory(model, onProgress).catch((error) => {
      recognizers.delete(model);
      throw new ModelDownloadError(error);
    }));
  }
  return recognizers.get(model)!;
}

/** True when the decoded sound has any audible level at all: digital silence makes Whisper invent captions. */
export function hasSignal(audio: Float32Array): boolean {
  for (let i = 0; i < audio.length; i++) {
    if (Math.abs(audio[i]!) > 1e-4) {
      return true;
    }
  }
  return false;
}

export async function transcribe(
  file: File,
  { model, language, onModelProgress }: { model: WhisperModel; language: string; onModelProgress?: (fraction: number) => void },
): Promise<Segment[]> {
  const audio = await decodeAudio(file);
  if (!hasSignal(audio)) {
    return [];
  }
  const recognize = await loadRecognizer(model, onModelProgress);
  const result = await recognize(audio, {
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
    task: 'transcribe',
    ...(language === 'auto' ? {} : { language }),
  });
  return normalizeSegments(result.chunks ?? [], audio.length / 16000);
}
