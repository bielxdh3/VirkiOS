import { describe, expect, it } from 'vitest';
import { calculateGeoDistances, isValidGeoPoint } from './geo-distance-calculator.service';

describe('geo-distance-calculator service', () => {
  it('computes distances in every unit between two coordinates', () => {
    const distances = calculateGeoDistances(
      { latitude: 51.5074, longitude: -0.1278 },
      { latitude: 48.8566, longitude: 2.3522 },
    )!;

    expect(distances.km).toBeCloseTo(343.5560603410416, 8);
    expect(distances.mile).toBeCloseTo(213.54292873183562, 8);
    expect(distances.meter).toBeCloseTo(343556.0603410416, 6);
    expect(distances.nmi).toBeCloseTo(185.50193809028144, 8);
  });

  it('handles equal coordinates, equator travel and valid boundary coordinates', () => {
    expect(
      calculateGeoDistances({ latitude: 12.5, longitude: -45 }, { latitude: 12.5, longitude: -45 }),
    ).toEqual({ km: 0, mile: 0, meter: 0, nmi: 0 });

    const equator = calculateGeoDistances(
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 1 },
    )!;
    expect(equator.km).toBeCloseTo(111.19492664455873, 8);
    expect(equator.meter).toBeCloseTo(111194.92664455874, 6);

    expect(
      calculateGeoDistances({ latitude: -90, longitude: -180 }, { latitude: 90, longitude: 180 }),
    ).not.toBeNull();
  });

  it('rejects missing, non-finite and out-of-range coordinates', () => {
    const origin = { latitude: 0, longitude: 0 };

    expect(calculateGeoDistances({ latitude: null, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: undefined, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: Number.NaN, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: Number.POSITIVE_INFINITY, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: 90.0001, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: -90.0001, longitude: 0 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: 0, longitude: 180.0001 }, origin)).toBeNull();
    expect(calculateGeoDistances({ latitude: 0, longitude: -180.0001 }, origin)).toBeNull();
    expect(isValidGeoPoint({ latitude: 45, longitude: 90 })).toBe(true);
  });
});