// Adapted from ConvertX (https://github.com/C4illin/ConvertX/blob/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters/vcf.ts).
// Copyright (c) C4illin. GNU Affero General Public License v3.0.
// Changes for Virki: runs in the browser on a File; reads CRLF line endings and folded lines (RFC 6350 section 3.2);
// keeps every phone and e-mail of a contact; property names are case-insensitive.

export class NoContactsError extends Error {
  constructor() {
    super('no contacts');
    this.name = 'NoContactsError';
  }
}

function add(contact: Record<string, string>, key: string, value: string) {
  contact[key] = contact[key] ? `${contact[key]}; ${value}` : value;
}

export function parseVCF(data: string): Record<string, string>[] {
  const unfolded = data.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
  const cards = unfolded
    .split(/BEGIN:VCARD/i)
    .slice(1)
    .map((card) => card.split(/END:VCARD/i)[0])
    .filter((card) => card);
  return cards
    .map((card) => {
      const lines = card.split('\n').filter((line) => line.trim());
      const contact: Record<string, string> = {};
      for (const line of lines) {
        const colonIndex = line.indexOf(':');
        if (colonIndex === -1) {
          continue;
        }
        const key = line.slice(0, colonIndex).trim().toUpperCase();
        const value = line.slice(colonIndex + 1).trim();
        if (key === 'FN') {
          contact['Full Name'] = value;
        }
        else if (key === 'N') {
          const parts = value.split(';');
          contact['Last Name'] = parts[0] || '';
          contact['First Name'] = parts[1] || '';
        }
        else if (key.startsWith('TEL')) {
          add(contact, 'Phone', value);
        }
        else if (key.startsWith('EMAIL')) {
          add(contact, 'Email', value);
        }
        else if (key === 'ORG') {
          contact.Organization = value.split(';')[0] || '';
        }
      }
      return contact;
    })
    .filter((contact) => Object.keys(contact).length > 0);
}

export function toCSV(data: Record<string, string>[]): string {
  if (!data.length) {
    return '';
  }
  const headers = new Set<string>();
  for (const row of data) {
    Object.keys(row).forEach((key) => headers.add(key));
  }
  const headerArray = Array.from(headers);
  const escape = (str: string) => `"${str.replace(/"/g, '""')}"`;
  const rows = data.map((row) => headerArray.map((h) => escape(row[h] || '')).join(','));
  return [headerArray.join(','), ...rows].join('\n');
}

/** Converts a vCard file to CSV. The UTF-8 BOM makes Excel open accented names correctly. */
export async function convertVcfToCsv(file: File): Promise<File> {
  const contacts = parseVCF(await file.text());
  if (!contacts.length) {
    throw new NoContactsError();
  }
  const name = `${file.name.replace(/\.[^.]+$/, '')}.csv`;
  return new File(['﻿', toCSV(contacts)], name, { type: 'text/csv' });
}
