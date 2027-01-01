import { describe, expect, it } from 'vitest';
import { calculateMttdl } from './mttdl-calculator.service';

const baseInput = {
  raidLevel: 'RAID 5',
  numDrives: 10,
  mtbf: 1000000,
  rebuildTime: 24,
  ber: -15,
  driveCapacityTB: 4,
  yearsToSimulate: 5,
};

describe('calculateMttdl', () => {
  it('computes hours, years and failure probability for every RAID level', () => {
    const expected: Record<string, [string, string, string]> = {
      'RAID 0': ['100000.00', '11.42', '35.4868%'],
      'RAID 1': ['4166666666.67', '475646.88', '0.0011%'],
      'RAID 5': ['462962962.96', '52849.65', '0.0095%'],
      'RAID 6': ['57870370.37', '6606.21', '0.0757%'],
      'RAID 10': ['4166666666.67', '475646.88', '0.0011%'],
      'RAID-Z1': ['14711880510.26', '1679438.41', '0.0003%'],
      'RAID-Z2': ['1838985063.78', '209929.80', '0.0024%'],
      'RAID-Z3': ['262712151.97', '29989.97', '0.0167%'],
      'RAID 50': ['1041666666.67', '118911.72', '0.0042%'],
    };

    for (const [raidLevel, [hours, years, probability]] of Object.entries(expected)) {
      const result = calculateMttdl({ ...baseInput, raidLevel });
      expect(result.error).toBeUndefined();
      expect((result.hours ?? Number.NaN).toFixed(2)).toBe(hours);
      expect((result.years ?? Number.NaN).toFixed(2)).toBe(years);
      expect(`${((result.failureProbability ?? Number.NaN) * 100).toFixed(4)}%`).toBe(probability);
    }
  });

  it('reports the minimum number of drives instead of returning infinity', () => {
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID 5', numDrives: 2 })).toEqual({
      error: 'too-few-drives',
      minDrives: 3,
    });
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID 6', numDrives: 3 })).toEqual({
      error: 'too-few-drives',
      minDrives: 4,
    });
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID-Z3', numDrives: 4 })).toEqual({
      error: 'too-few-drives',
      minDrives: 5,
    });
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID 50', numDrives: 9 })).toEqual({
      error: 'too-few-drives',
      minDrives: 10,
    });
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID 50', numDrives: 10 }).error).toBeUndefined();
  });

  it('rejects unknown levels and non-finite or non-positive values', () => {
    expect(calculateMttdl({ ...baseInput, raidLevel: 'RAID 99' })).toEqual({ error: 'invalid-input' });
    expect(calculateMttdl({ ...baseInput, numDrives: 2.5 })).toEqual({ error: 'invalid-input' });
    expect(calculateMttdl({ ...baseInput, numDrives: Number.NaN })).toEqual({ error: 'invalid-input' });
    expect(calculateMttdl({ ...baseInput, mtbf: 0 })).toEqual({ error: 'invalid-input' });
    expect(calculateMttdl({ ...baseInput, rebuildTime: Number.POSITIVE_INFINITY })).toEqual({ error: 'invalid-input' });
    expect(calculateMttdl({ ...baseInput, yearsToSimulate: 0 })).toEqual({ error: 'invalid-input' });
  });
});