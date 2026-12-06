import { usePrefsStore } from './prefs.store';
import type { Motion } from './prefs.store';

export { dust };

const PAD = 60;
const BIG_AREA = 250_000;
const SAFETY_MS = 3000;

/**
 * Turns an element's row into 2 px particles that drift away left to right (~1.6 s).
 * Call before the element is hidden. The canvas is removed by a timer, so it disappears even if no
 * animation frame ever runs. Returns the canvas, or null when motion is not "completas" or nothing can be drawn.
 */
function dust(el: HTMLElement, opts: { motion?: Motion } = {}): HTMLCanvasElement | null {
  const motion = opts.motion ?? usePrefsStore().motion;
  if (motion !== 'completas') {
    return null;
  }
  const r = el.getBoundingClientRect();
  const w = Math.floor(r.width);
  const h = Math.floor(r.height);
  if (w <= 0 || h <= 0) {
    return null;
  }
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const o = off.getContext('2d');
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d');
  if (!o || !c) {
    return null;
  }

  // Large elements use bigger particles so the count stays bounded.
  const STEP = w * h > BIG_AREA ? 4 : 2;
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const cs = getComputedStyle(el);
  const rootCs = getComputedStyle(document.documentElement);
  const cy = Math.min(h / 2, 24);
  o.fillStyle = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : '#16181F';
  o.strokeStyle = rootCs.getPropertyValue('--vk-border').trim() || '#23262E';
  o.beginPath();
  if (typeof o.roundRect === 'function') {
    o.roundRect(0.5, 0.5, w - 1, h - 1, 10);
  }
  else {
    o.rect(0.5, 0.5, w - 1, h - 1);
  }
  o.fill();
  o.stroke();
  o.font = `400 13.5px ${rootCs.getPropertyValue('--vk-font').trim() || 'Sora, sans-serif'}`;
  o.textBaseline = 'middle';
  o.fillStyle = cs.color || '#E8EAED';
  o.fillText((el.textContent ?? '').replace(/\s+/g, ' ').trim(), 16, cy + 1);

  const img = o.getImageData(0, 0, w, h).data;
  const ps: { x: number; y: number; c: string; d: number; vx: number; vy: number; w: number; l: number }[] = [];
  for (let y = 0; y < h; y += STEP) {
    for (let x = 0; x < w; x += STEP) {
      const k = (y * w + x) * 4;
      if (img[k + 3] < 40) {
        continue;
      }
      ps.push({
        x,
        y,
        c: `rgb(${img[k]},${img[k + 1]},${img[k + 2]})`,
        d: (x / w) * 700 + Math.random() * 220,
        vx: 14 + Math.random() * 46,
        vy: -(18 + Math.random() * 58),
        w: Math.random() * 6.28,
        l: 900 + Math.random() * 700,
      });
    }
  }

  const W = w + PAD * 2;
  const H = h + PAD * 2;
  cv.width = W * dpr;
  cv.height = H * dpr;
  c.scale?.(dpr, dpr);
  cv.setAttribute('data-vk-particles', '');
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, {
    position: 'fixed',
    pointerEvents: 'none',
    zIndex: '60',
    left: `${r.left - PAD}px`,
    top: `${r.top - PAD}px`,
    width: `${W}px`,
    height: `${H}px`,
  });
  document.body.appendChild(cv);

  const t0 = performance.now();
  const frame = (t: number) => {
    if (!cv.isConnected) {
      return;
    }
    const e = t - t0;
    c.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of ps) {
      const k = (e - p.d) / 1000;
      let x = p.x + PAD;
      let y = p.y + PAD;
      let al = 1;
      let sz = STEP;
      if (k > 0) {
        const q = Math.min(1, (k * 1000) / p.l);
        x += p.vx * k + Math.sin(p.w + k * 5) * 4 * q;
        y += p.vy * k - 14 * k * k;
        al = 1 - q;
        sz = STEP * (1 - q * 0.6);
        if (q < 1) {
          alive++;
        }
      }
      else {
        alive++;
      }
      if (al <= 0) {
        continue;
      }
      c.globalAlpha = al;
      c.fillStyle = p.c;
      c.fillRect(x, y, sz, sz);
    }
    if (alive) {
      requestAnimationFrame(frame);
    }
    else {
      cv.remove();
    }
  };
  frame(t0);
  setTimeout(() => cv.remove(), SAFETY_MS);
  return cv;
}
