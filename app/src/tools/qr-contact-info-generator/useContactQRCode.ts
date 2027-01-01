import { computed, ref, watchEffect } from 'vue';
import QRCode, { type QRCodeToDataURLOptions } from 'qrcode';
import type { MaybeRef } from '@vueuse/core';
import { get } from '@vueuse/core';

interface IContactQRCodeOptions {
  fullName: MaybeRef<string>;
  jobRole: MaybeRef<string>;
  phoneNumber: MaybeRef<string>;
  email: MaybeRef<string>;
  website: MaybeRef<string>;
  address: MaybeRef<string>;
  color: { foreground: MaybeRef<string>; background: MaybeRef<string> };
  options?: QRCodeToDataURLOptions;
}

function escapeVCardText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

// Computed vCard to ensure reactivity works correctly
function useVCard(options: IContactQRCodeOptions) {
  return computed(() => {
    const fields = [
      ['FN', get(options.fullName), true],
      ['TITLE', get(options.jobRole), true],
      ['TEL', get(options.phoneNumber), false],
      ['EMAIL', get(options.email), false],
      ['URL', get(options.website), false],
      ['ADR', get(options.address), true],
    ] as const;
    const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
    for (const [property, rawValue, escape] of fields) {
      const value = rawValue.trim();
      if (value) {
        lines.push(`${property}:${escape ? escapeVCardText(value) : value}`);
      }
    }
    if (lines.length === 2) {
      return '';
    }
    lines.push('END:VCARD');
    return lines.join('\n');
  });
}

export function useContactQRCode(options: IContactQRCodeOptions) {
  const qrcode = ref('');
  const error = ref('');
  const vCardText = useVCard(options); // Computed property for reactivity
  let renderId = 0;

  watchEffect(async () => {
    const text = vCardText.value;
    const dark = get(options.color.foreground);
    const light = get(options.color.background);
    const id = ++renderId;

    if (!text) {
      qrcode.value = '';
      error.value = '';
      return;
    }

    try {
      const dataUrl = await QRCode.toDataURL(text, {
        color: { dark, light },
        errorCorrectionLevel: 'M',
        ...options.options,
      });
      if (id === renderId) {
        qrcode.value = dataUrl;
        error.value = '';
      }
    } catch (e) {
      if (id === renderId) {
        qrcode.value = '';
        error.value = `Failed to generate QR code: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
  });

  return { qrcode, error };
}