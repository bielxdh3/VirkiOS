import { describe, expect, it } from 'vitest';
import { hasInvalidEntity, parseJavaEntitiesToUnicode, parseUnicodeToJavaEntities } from './unicode-characters-to-java-entities.service';

describe('unicode-to-entities', () => {
  describe('convertTextToUnicode', () => {
    it('a unicode string is converted to java entities representation', () => {
      expect(parseUnicodeToJavaEntities('là')).toBe('l\\u00E0');
      expect(parseUnicodeToJavaEntities('sơn tùng MTP')).toBe('s\\u01A1n t\\u00F9ng MTP');
      expect(parseUnicodeToJavaEntities('')).toBe('');
    });
  });

  describe('entities-to-unicode', () => {
    it('java entities string is converted to its unicode representation', () => {
      expect(parseJavaEntitiesToUnicode('l\u00E0')).toBe('là');
      expect(parseJavaEntitiesToUnicode('s\u01A1n t\u00F9ng MTP')).toBe('sơn tùng MTP');
      expect(parseJavaEntitiesToUnicode('')).toBe('');
    });
  });
});

describe('invalid entities', () => {
  it('flags a \\u without four hex digits', () => {
    expect(['\\uZZZZ', 'a\\u41', '\\\\\\u1'].map(hasInvalidEntity)).toEqual([true, true, true]);
    expect(['\\u0041', 'C:\\temp', '\\\\users', 'plain'].map(hasInvalidEntity)).toEqual([false, false, false, false]);
  });
});
