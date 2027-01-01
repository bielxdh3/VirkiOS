import haversine from 'haversine';

export interface GeoPoint {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}

export interface GeoDistances {
  km: number;
  mile: number;
  meter: number;
  nmi: number;
}

export function isValidGeoPoint(point: GeoPoint): point is { latitude: number; longitude: number } {
  return (
    typeof point.latitude === 'number'
    && Number.isFinite(point.latitude)
    && point.latitude >= -90
    && point.latitude <= 90
    && typeof point.longitude === 'number'
    && Number.isFinite(point.longitude)
    && point.longitude >= -180
    && point.longitude <= 180
  );
}

export function calculateGeoDistances(start: GeoPoint, end: GeoPoint): GeoDistances | null {
  if (!isValidGeoPoint(start) || !isValidGeoPoint(end)) {
    return null;
  }

  return {
    km: haversine(start, end, { unit: 'km' }) as number,
    mile: haversine(start, end, { unit: 'mile' }) as number,
    meter: haversine(start, end, { unit: 'meter' }) as number,
    nmi: haversine(start, end, { unit: 'nmi' }) as number,
  };
}