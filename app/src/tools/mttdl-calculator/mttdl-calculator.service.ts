export interface MttdlInput {
  raidLevel: string;
  numDrives: number;
  mtbf: number;
  rebuildTime: number;
  ber: number;
  driveCapacityTB: number;
  yearsToSimulate: number;
}

export const mttdlMinimumDrives: Record<string, number> = {
  'RAID 0': 1,
  'RAID 1': 2,
  'RAID 5': 3,
  'RAID 6': 4,
  'RAID 10': 4,
  'RAID-Z1': 3,
  'RAID-Z2': 4,
  'RAID-Z3': 5,
  'RAID 50': 10,
};

export interface MttdlResult {
  error?: 'invalid-input' | 'too-few-drives';
  minDrives?: number;
  hours?: number;
  years?: number;
  failureProbability?: number;
}

function basicMTTDL(raidLevel: string, numDrives: number, mtbf: number, rebuildTime: number) {
  const λ = 1 / mtbf;
  switch (raidLevel) {
    case 'RAID 0':
      return mtbf / numDrives;
    case 'RAID 1':
      return mtbf / (numDrives * λ * rebuildTime);
    case 'RAID 5':
      return mtbf / (numDrives * (numDrives - 1) * λ * rebuildTime);
    case 'RAID 6':
      return mtbf / (numDrives * (numDrives - 1) * (numDrives - 2) * λ * rebuildTime);
    case 'RAID 10':
      return mtbf / (numDrives * λ * rebuildTime);
    default:
      return 0;
  }
}

function getMTTDL({
  raidLevel,
  numDrives,
  mtbf,
  rebuildTime,
  ber,
  driveCapacityTB,
}: {
  raidLevel: string;
  numDrives: number;
  mtbf: number;
  rebuildTime: number;
  ber: number;
  driveCapacityTB: number;
}) {
  const λ = 1 / mtbf;
  const bitsPerDrive = driveCapacityTB * 1e12 * 8;
  const unrecoverableReadProb = 1 - (1 - 10 ** ber) ** bitsPerDrive;
  const groupSize = 5;
  const numGroups = Math.floor(numDrives / groupSize);

  switch (raidLevel) {
    case 'RAID-Z1':
      return mtbf / (numDrives * (numDrives - 1) * λ * rebuildTime * unrecoverableReadProb);
    case 'RAID-Z2':
      return mtbf / (numDrives * (numDrives - 1) * (numDrives - 2) * λ * rebuildTime * unrecoverableReadProb);
    case 'RAID-Z3':
      return (
        mtbf
        / (numDrives * (numDrives - 1) * (numDrives - 2) * (numDrives - 3) * λ * rebuildTime * unrecoverableReadProb)
      );
    case 'RAID 50':
      return mtbf / (numGroups * groupSize * (groupSize - 1) * λ * rebuildTime);
    default:
      return basicMTTDL(raidLevel, numDrives, mtbf, rebuildTime);
  }
}

export function calculateMttdl(input: MttdlInput): MttdlResult {
  const { raidLevel, numDrives, mtbf, rebuildTime, ber, driveCapacityTB, yearsToSimulate } = input;
  const minDrives = mttdlMinimumDrives[raidLevel];
  if (minDrives === undefined || !Number.isFinite(numDrives) || !Number.isInteger(numDrives) || numDrives < 1) {
    return { error: 'invalid-input' };
  }
  if (
    !Number.isFinite(mtbf)
    || !Number.isFinite(rebuildTime)
    || !Number.isFinite(ber)
    || !Number.isFinite(driveCapacityTB)
    || !Number.isFinite(yearsToSimulate)
    || mtbf <= 0
    || rebuildTime <= 0
    || driveCapacityTB <= 0
    || yearsToSimulate <= 0
  ) {
    return { error: 'invalid-input' };
  }
  if (numDrives < minDrives) {
    return { error: 'too-few-drives', minDrives };
  }

  const hours = getMTTDL({ raidLevel, numDrives, mtbf, rebuildTime, ber, driveCapacityTB });
  if (!Number.isFinite(hours) || hours <= 0) {
    return { error: 'invalid-input' };
  }

  const years = hours / 8760;
  const simulationHours = yearsToSimulate * 365.25 * 24;
  const failureProbability = 1 - Math.exp(-simulationHours / hours);
  return { hours, years, failureProbability };
}