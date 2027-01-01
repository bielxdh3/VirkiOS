import {
  calculateCheckDigitForGTIN,
  getFormatOfMinifiedGTIN,
  isValidGTIN,
  removeGTINLeadingZerosToUpcOrGTIN13,
} from 'gtin-validator';
import { translate as t } from '@/plugins/i18n.plugin';

export interface GtinDetails {
  isValid: boolean;
  error: string;
  format: string;
  minified: string;
  minifiedFormat: string;
  checkDigit: string;
}

export function analyzeGtin(input: string): GtinDetails | null {
  const gtin = input.trim();
  if (!gtin) {
    return null;
  }

  const isValid = isValidGTIN(gtin);
  const hasGtinStructure = /^(?:\d{8}|\d{12,14})$/.test(gtin);

  let error = '';
  if (!isValid) {
    if (!/^\d+$/.test(gtin)) {
      error = t('tools.gtin-validator.service.text.invalid-characters');
    }
    else if (!hasGtinStructure) {
      error = t('tools.gtin-validator.service.text.invalid-length');
    }
    else {
      error = t('tools.gtin-validator.service.text.invalid-check-digit');
    }
  }

  return {
    isValid,
    error,
    format: isValid ? `GTIN-${gtin.length}` : '',
    minified: isValid
      ? gtin.length === 8
        ? gtin
        : removeGTINLeadingZerosToUpcOrGTIN13(gtin)
      : '',
    minifiedFormat: isValid ? getFormatOfMinifiedGTIN(gtin) : '',
    checkDigit: hasGtinStructure ? calculateCheckDigitForGTIN(gtin.slice(0, -1)) : '',
  };
}