import { describe, expect, it } from 'vitest';
import { parseTypedRows, parseTypedValue } from './typed-values';

describe('typed table values', () => {
  it('parses numbers, booleans and null while leaving text alone', () => {
    expect(parseTypedValue('30')).toBe(30);
    expect(parseTypedValue('-1.5')).toBe(-1.5);
    expect(parseTypedValue('true')).toBe(true);
    expect(parseTypedValue('false')).toBe(false);
    expect(parseTypedValue('null')).toBeNull();
    expect(parseTypedValue('Alice')).toBe('Alice');
    expect(parseTypedValue('')).toBe('');
  });

  it('keeps large integers exact', () => {
    expect(String(parseTypedValue('9007199254740993'))).toBe('9007199254740993');
  });

  it('does not truncate cells with trailing or extra tokens', () => {
    expect(parseTypedValue('1,')).toBe('1,');
    expect(parseTypedValue('5,x:1')).toBe('5,x:1');
    expect(parseTypedValue('1,v:2')).toBe('1,v:2');
    expect(parseTypedValue('1,2')).toBe('1,2');
    expect(parseTypedValue('[1, 2]')).toEqual([1, 2]);
    expect(parseTypedValue('{"a": 1}')).toEqual({ a: 1 });
    expect(parseTypedValue('"quoted"')).toBe('quoted');
  });

  it('maps every cell of every row', () => {
    expect(parseTypedRows([{ name: 'Alice', age: '30', active: 'true' }])).toEqual([
      { name: 'Alice', age: 30, active: true },
    ]);
  });
});
