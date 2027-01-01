import { describe, expect, it } from 'vitest';
import { type FitnessInputs, calculateFitness, convertMeasurement, convertWeight } from './fitness-computer.service';

const baseInputs: FitnessInputs = {
  unitSystem: 'metric',
  formula: 'bmr',
  gender: 'male',
  activity: 'moderate',
  age: 30,
  height: 180,
  weight: 75,
  neck: 40,
  waist: 80,
  hip: 95,
};

function inputs(overrides: Partial<FitnessInputs>): FitnessInputs {
  return { ...baseInputs, ...overrides };
}

describe('fitness-computer service', () => {
  it('computes BMR and TDEE for both genders and every activity level', () => {
    expect(calculateFitness(inputs({ formula: 'bmr' }))).toEqual({ error: '', bmr: 1730 });
    expect(calculateFitness(inputs({ formula: 'bmr', gender: 'female' }))).toEqual({ error: '', bmr: 1564 });

    const expectedTdee: Record<FitnessInputs['activity'], number> = {
      sedentary: 2076,
      light: 2379,
      moderate: 2682,
      active: 2984,
      very_active: 3287,
      extra_active: 3633,
    };
    for (const [activity, tdee] of Object.entries(expectedTdee)) {
      expect(calculateFitness(inputs({ formula: 'tdee', activity: activity as FitnessInputs['activity'] }))).toEqual({
        error: '',
        tdee,
      });
    }
  });

  it('computes BMI, healthy range and every category label', () => {
    const expected: [number, number, string][] = [
      [50, 15.4, 'Severe underweight'],
      [52, 16, 'Moderate underweight'],
      [58, 17.9, 'Mild underweight'],
      [75, 23.1, 'Normal'],
      [90, 27.8, 'Overweight'],
      [105, 32.4, 'Obese class I'],
      [120, 37, 'Obese class II'],
      [135, 41.7, 'Obese class III'],
    ];

    for (const [weight, value, category] of expected) {
      expect(calculateFitness(inputs({ formula: 'bmi', weight }))).toEqual({
        error: '',
        bmi: { value, category, healthyMin: 59.9, healthyMax: 80.7 },
      });
    }
  });

  it('computes ideal weight in kilograms and converts to pounds in US units', () => {
    expect(calculateFitness(inputs({ formula: 'idealWeight' }))).toEqual({
      error: '',
      idealWeight: { average: 74.1, devine: 75, hamwi: 77.3, miller: 71.5, robinson: 72.6 },
    });
    expect(calculateFitness(inputs({ formula: 'idealWeight', gender: 'female' }))).toEqual({
      error: '',
      idealWeight: { average: 68.8, devine: 70.5, hamwi: 69.4, miller: 67.9, robinson: 67.5 },
    });

    // 70 in and 165.35 lbs are the US equivalent of the 177.8 cm default used here.
    expect(calculateFitness(inputs({ formula: 'idealWeight', unitSystem: 'us', height: 70, weight: 165.35 }))).toEqual({
      error: '',
      idealWeight: {
        average: 159.39,
        devine: 160.94,
        hamwi: 165.35,
        miller: 154.98,
        robinson: 156.53,
      },
    });
  });

  it('computes US Navy and BMI-derived body fat for men and women, using the entered age', () => {
    expect(calculateFitness(inputs({ formula: 'bodyFatUS' }))).toEqual({
      error: '',
      bodyFat: { percentage: 10.3, fatMass: 7.7, leanMass: 67.3 },
    });
    expect(
      calculateFitness(inputs({ formula: 'bodyFatUS', gender: 'female', height: 165, weight: 65, neck: 33, waist: 72, hip: 98 })),
    ).toEqual({
      error: '',
      bodyFat: { percentage: 26.9, fatMass: 17.5, leanMass: 47.5 },
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatUS', unitSystem: 'us', height: 70.87, weight: 165.35, neck: 15.75, waist: 31.5 }))).toEqual({
      error: '',
      bodyFat: { percentage: 10.3, fatMass: 16.98, leanMass: 148.37 },
    });

    expect(calculateFitness(inputs({ formula: 'bodyFatBMI', age: 30 }))).toEqual({
      error: '',
      bodyFat: { percentage: 18.5, fatMass: 13.9, leanMass: 61.1 },
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatBMI', age: 40 }))).toEqual({
      error: '',
      bodyFat: { percentage: 20.8, fatMass: 15.6, leanMass: 59.4 },
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatBMI', age: 40, gender: 'female' }))).toEqual({
      error: '',
      bodyFat: { percentage: 31.6, fatMass: 23.7, leanMass: 51.3 },
    });
  });

  it('computes max heart rate and every zone from age alone', () => {
    const result = calculateFitness(inputs({ formula: 'maxHR', height: null, weight: null }));
    expect(result).toEqual({
      error: '',
      maxHR: {
        maxHeartRate: 187,
        zones: [
          { name: 'Zone 1 - Recovery', text: '94 - 112: Very light activity, warm-up and recovery' },
          { name: 'Zone 2 - Endurance', text: '112 - 131: Light aerobic, fat burning, base fitness' },
          { name: 'Zone 3 - Aerobic', text: '131 - 150: Moderate aerobic, cardiovascular improvement' },
          { name: 'Zone 4 - Threshold', text: '150 - 168: Hard effort, lactate threshold training' },
          { name: 'Zone 5 - Maximum', text: '168 - 187: Maximum effort, anaerobic capacity' },
        ],
      },
    });
  });

  it('reports clear errors for missing, non-positive and out-of-range inputs', () => {
    expect(calculateFitness(inputs({ formula: 'bmr', height: null }))).toEqual({
      error: 'Enter valid numbers for every required field.',
    });
    expect(calculateFitness(inputs({ formula: 'bmr', height: 0 }))).toEqual({
      error: 'Height and weight must be greater than zero.',
    });
    expect(calculateFitness(inputs({ formula: 'bmr', weight: 0 }))).toEqual({
      error: 'Height and weight must be greater than zero.',
    });
    expect(calculateFitness(inputs({ formula: 'bmr', age: 0 }))).toEqual({
      error: 'Age must be between 1 and 120.',
    });
    expect(calculateFitness(inputs({ formula: 'maxHR', age: 121 }))).toEqual({
      error: 'Age must be between 1 and 120.',
    });
    expect(calculateFitness(inputs({ formula: 'bmi', height: null, weight: null }))).toEqual({
      error: 'Enter valid numbers for every required field.',
    });
    expect(calculateFitness(inputs({ formula: 'idealWeight', height: 0 }))).toEqual({
      error: 'Height and weight must be greater than zero.',
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatBMI', height: 0 }))).toEqual({
      error: 'Height and weight must be greater than zero.',
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatUS', waist: 40 }))).toEqual({
      error: 'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatUS', gender: 'female', hip: 0 }))).toEqual({
      error: 'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatUS', gender: 'female', hip: null }))).toEqual({
      error: 'Enter valid numbers for every required field.',
    });
    expect(calculateFitness(inputs({ formula: 'bodyFatUS', gender: 'female', waist: 30, hip: 5, neck: 40 }))).toEqual({
      error: 'Neck, waist and hip (for women) must be positive, and the waist must be larger than the neck.',
    });
  });

  it('keeps null measurements and weights null when converting units', () => {
    expect(convertMeasurement(null, true)).toBeNull();
    expect(convertMeasurement(180, true)).toBe(70.87);
    expect(convertMeasurement(70, false)).toBe(177.8);
    expect(convertWeight(null, true)).toBeNull();
    expect(convertWeight(75, true)).toBe(165.35);
    expect(convertWeight(165.35, false)).toBe(75);
  });
});