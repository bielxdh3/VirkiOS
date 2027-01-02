import {
  type ActivityLevel,
  type BMICategory,
  type Gender,
  calculateBMI,
  calculateBMR,
  calculateBodyFat,
  calculateHeartRateZones,
  calculateIdealWeight,
  calculateTDEE,
  cmToInches,
  inchesToCm,
  kgToLbs,
  lbsToKg,
} from '@finegym/fitness-calc';
import { translate as t } from '@/plugins/i18n.plugin';

export type FitnessFormula = 'bmr' | 'tdee' | 'bmi' | 'idealWeight' | 'bodyFatUS' | 'bodyFatBMI' | 'maxHR';
export type FitnessUnitSystem = 'metric' | 'us';

export interface FitnessInputs {
  unitSystem: FitnessUnitSystem;
  formula: FitnessFormula;
  gender: Gender;
  activity: ActivityLevel;
  age: number | null;
  height: number | null;
  weight: number | null;
  neck: number | null;
  waist: number | null;
  hip: number | null;
}

export interface FitnessComputation {
  error: string;
  bmr?: number;
  tdee?: number;
  bmi?: { value: number; category: string; healthyMin: number; healthyMax: number };
  idealWeight?: { average: number; devine: number; hamwi: number; miller: number; robinson: number };
  bodyFat?: { percentage: number; fatMass: number; leanMass: number };
  maxHR?: { maxHeartRate: number; zones: { name: string; text: string }[] };
}

interface ValidatedInputs {
  age: number;
  heightCm: number;
  weightKg: number;
  neckCm: number;
  waistCm: number;
  hipCm: number;
}

const BMI_CATEGORY_KEYS: Record<BMICategory, string> = {
  underweight_severe: 'label-bmi-category-underweight-severe',
  underweight_moderate: 'label-bmi-category-underweight-moderate',
  underweight_mild: 'label-bmi-category-underweight-mild',
  normal: 'label-bmi-category-normal',
  overweight: 'label-bmi-category-overweight',
  obese_class_1: 'label-bmi-category-obese-class-1',
  obese_class_2: 'label-bmi-category-obese-class-2',
  obese_class_3: 'label-bmi-category-obese-class-3',
};

const FORMULA_NEEDS = {
  height: new Set<FitnessFormula>(['bmr', 'tdee', 'bmi', 'idealWeight', 'bodyFatUS', 'bodyFatBMI']),
  weight: new Set<FitnessFormula>(['bmr', 'tdee', 'bmi', 'bodyFatUS', 'bodyFatBMI']),
  age: new Set<FitnessFormula>(['bmr', 'tdee', 'bodyFatBMI', 'maxHR']),
} as const;

function isNumber(value: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateAndConvert(input: FitnessInputs): { error: string } | { values: ValidatedInputs } {
  const { formula } = input;
  const needsHeight = FORMULA_NEEDS.height.has(formula);
  const needsWeight = FORMULA_NEEDS.weight.has(formula);
  const needsAge = FORMULA_NEEDS.age.has(formula);
  const needsNavyMeasurements = formula === 'bodyFatUS';
  const needsHip = needsNavyMeasurements && input.gender === 'female';

  const missingValue =
    (needsHeight && !isNumber(input.height))
    || (needsWeight && !isNumber(input.weight))
    || (needsAge && !isNumber(input.age))
    || (needsNavyMeasurements && (!isNumber(input.neck) || !isNumber(input.waist)))
    || (needsHip && !isNumber(input.hip));

  if (missingValue) {
    return { error: t('tools.fitness-computer.texts.invalid-numbers') };
  }

  const toCm = (value: number) => (input.unitSystem === 'metric' ? value : inchesToCm(value));
  const toKg = (value: number) => (input.unitSystem === 'metric' ? value : lbsToKg(value));

  const heightCm = needsHeight ? toCm(input.height!) : 0;
  const weightKg = needsWeight ? toKg(input.weight!) : 0;
  const age = needsAge ? input.age! : 0;
  const neckCm = needsNavyMeasurements ? toCm(input.neck!) : 0;
  const waistCm = needsNavyMeasurements ? toCm(input.waist!) : 0;
  const hipCm = needsHip ? toCm(input.hip!) : 0;

  if ((needsHeight && heightCm <= 0) || (needsWeight && weightKg <= 0)) {
    return { error: t('tools.fitness-computer.texts.invalid-height-weight') };
  }

  if (needsAge && (age < 1 || age > 120)) {
    return { error: t('tools.fitness-computer.texts.invalid-age') };
  }

  if (needsNavyMeasurements) {
    const measurementsPositive = neckCm > 0 && waistCm > 0 && (!needsHip || hipCm > 0);
    const logInputPositive = input.gender === 'male' ? waistCm > neckCm : waistCm + hipCm > neckCm;
    if (!measurementsPositive || !logInputPositive) {
      return { error: t('tools.fitness-computer.texts.invalid-body-fat-measurements') };
    }
  }

  return { values: { age, heightCm, weightKg, neckCm, waistCm, hipCm } };
}

function calculateBodyFatFromBMI(
  gender: Gender,
  weightKg: number,
  heightCm: number,
  age: number,
): { bodyFatPercentage: number; fatMass: number; leanMass: number } {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const rawPercentage = 1.2 * bmi + 0.23 * age - 10.8 * (gender === 'male' ? 1 : 0) - 5.4;
  const bodyFatPercentage = Math.max(0, Math.min(rawPercentage, 70));
  const fatMass = weightKg * (bodyFatPercentage / 100);
  return {
    bodyFatPercentage: Math.round(bodyFatPercentage * 10) / 10,
    fatMass: Math.round(fatMass * 10) / 10,
    leanMass: Math.round((weightKg - fatMass) * 10) / 10,
  };
}

function convertBodyFatResult(
  input: FitnessInputs,
  result: { bodyFatPercentage: number; fatMass: number; leanMass: number },
) {
  return {
    percentage: result.bodyFatPercentage,
    fatMass: input.unitSystem === 'metric' ? result.fatMass : kgToLbs(result.fatMass),
    leanMass: input.unitSystem === 'metric' ? result.leanMass : kgToLbs(result.leanMass),
  };
}

export function calculateFitness(input: FitnessInputs): FitnessComputation {
  const validated = validateAndConvert(input);
  if ('error' in validated) {
    return { error: validated.error };
  }

  const { age, heightCm, weightKg, neckCm, waistCm, hipCm } = validated.values;

  switch (input.formula) {
    case 'bmr':
      return { error: '', bmr: calculateBMR(weightKg, heightCm, age, input.gender).bmr };
    case 'tdee':
      return {
        error: '',
        tdee: calculateTDEE(weightKg, heightCm, age, input.gender, input.activity).tdee,
      };
    case 'bmi': {
      const result = calculateBMI(weightKg, heightCm);
      return {
        error: '',
        bmi: {
          value: result.bmi,
          category: t(`tools.fitness-computer.texts.${BMI_CATEGORY_KEYS[result.category]}`),
          healthyMin: result.healthyWeightRange.min,
          healthyMax: result.healthyWeightRange.max,
        },
      };
    }
    case 'idealWeight': {
      const metric = calculateIdealWeight(heightCm, input.gender);
      const values =
        input.unitSystem === 'metric'
          ? metric
          : {
              robinson: kgToLbs(metric.robinson),
              miller: kgToLbs(metric.miller),
              devine: kgToLbs(metric.devine),
              hamwi: kgToLbs(metric.hamwi),
              average: kgToLbs(metric.average),
            };
      return { error: '', idealWeight: values };
    }
    case 'bodyFatUS': {
      const result = calculateBodyFat(
        input.gender,
        weightKg,
        { waistCm, neckCm, heightCm, hipCm },
        'us_navy',
      );
      return { error: '', bodyFat: convertBodyFatResult(input, result) };
    }
    case 'bodyFatBMI':
      return {
        error: '',
        bodyFat: convertBodyFatResult(input, calculateBodyFatFromBMI(input.gender, weightKg, heightCm, age)),
      };
    case 'maxHR': {
      const result = calculateHeartRateZones(age);
      return {
        error: '',
        maxHR: {
          maxHeartRate: result.maxHeartRate,
          zones: result.zones.map((zone) => ({
            name: zone.name,
            text: `${zone.min} - ${zone.max}: ${zone.description}`,
          })),
        },
      };
    }
  }
}

export function convertMeasurement(value: number | null, toUs: boolean): number | null {
  if (value === null) {
    return null;
  }
  return toUs ? cmToInches(value) : inchesToCm(value);
}

export function convertWeight(value: number | null, toUs: boolean): number | null {
  if (value === null) {
    return null;
  }
  return toUs ? kgToLbs(value) : lbsToKg(value);
}