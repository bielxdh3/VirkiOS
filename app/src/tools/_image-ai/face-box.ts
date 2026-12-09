// What the picture tools need to know about a face, and how to get it from MediaPipe's answer. No browser needed.
export { toFaceBoxes, EYE_RIGHT, EYE_LEFT };
export type { FaceBox };

interface FaceBox {
  /** Pixels of the picture. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** BlazeFace gives six points: right eye, left eye, nose tip, mouth, right ear, left ear (in the picture's own left and right of the person). */
  keypoints: { x: number; y: number }[];
}

const EYE_RIGHT = 0;
const EYE_LEFT = 1;

interface RawDetection {
  boundingBox?: { originX: number; originY: number; width: number; height: number };
  keypoints: { x: number; y: number }[];
}

/** MediaPipe boxes are in pixels, keypoints in 0..1. Boxes are kept inside the picture and sorted by size. */
function toFaceBoxes(detections: RawDetection[], width: number, height: number): FaceBox[] {
  return detections
    .filter((d) => d.boundingBox && d.boundingBox.width > 0 && d.boundingBox.height > 0)
    .map((d) => {
      const b = d.boundingBox!;
      const x = Math.max(0, b.originX);
      const y = Math.max(0, b.originY);
      return {
        x,
        y,
        width: Math.min(width - x, b.width),
        height: Math.min(height - y, b.height),
        keypoints: d.keypoints.map((k) => ({ x: k.x * width, y: k.y * height })),
      };
    })
    .sort((a, b) => b.width * b.height - a.width * a.height);
}
