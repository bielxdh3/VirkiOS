import { describe, expect, it } from 'vitest';
import { areaFits, planWindow } from './service';

describe('object-eraser regressions (found in review)', () => {
  it('knows when the marked area is bigger than the square the model can see (the rest would be left as it was)', () => {
    // A 3000 x 1000 picture with the box over all of it: the window is 1000 x 1000, a third of the area.
    const whole = { x: 0, y: 0, width: 3000, height: 1000 };
    expect(areaFits(planWindow(3000, 1000, whole), whole)).toBe(false);
    // A wide strip 1500 px long does not fit either.
    const strip = { x: 100, y: 400, width: 1500, height: 100 };
    expect(areaFits(planWindow(3000, 1000, strip), strip)).toBe(false);
  });

  it('accepts an object that fits, however big the picture is', () => {
    const object = { x: 1000, y: 800, width: 300, height: 400 };
    expect(areaFits(planWindow(4000, 3000, object), object)).toBe(true);
  });
});
