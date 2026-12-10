// Runs one heavy pixel job off the page (see pixel-job.ts). The page can terminate this worker at any time.
import { type PixelJob, runPixelJob } from './pixel-job';

self.onmessage = ({ data }: MessageEvent<PixelJob>) => {
  const reply = self as unknown as Worker;
  try {
    let last = 0;
    const pixels = runPixelJob(data, (fraction) => {
      // A message for every row would cost more than it tells.
      if (fraction - last >= 0.02 || fraction === 1) {
        last = fraction;
        reply.postMessage({ progress: fraction });
      }
    });
    reply.postMessage({ ok: true, pixels }, [pixels.data.buffer]);
  }
  catch (error) {
    reply.postMessage({ ok: false, error: String(error) });
  }
};
