import { describe, it, expect } from 'vitest';
import { toE164, formatPhone, maskPhone } from './phone';

describe('toE164', () => {
  it.each([
    ['(11) 99999-8888', '+5511999998888'],
    ['11999998888', '+5511999998888'],
    ['11 99999 8888', '+5511999998888'],
    ['1133334444', '+551133334444'],
    ['(11) 3333-4444', '+551133334444'],
    ['011999998888', '+5511999998888'],
    ['  (11) 99999-8888  ', '+5511999998888'],
  ])('adds the Brazilian country code to the local number %s', (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each([
    ['+351 912 345 678', '+351912345678'],
    ['+55 (11) 99999-8888', '+5511999998888'],
    ['+5511999998888', '+5511999998888'],
    ['+12345678', '+12345678'],
    ['+123456789012345', '+123456789012345'],
  ])('keeps the country code typed with "+" in %s', (input, expected) => {
    expect(toE164(input)).toBe(expected);
  });

  it.each([
    ['123'],
    ['abc'],
    ['119999988881'],
    ['5511999998888'],
    ['999998888'],
    ['+55119'],
    ['+1234567'],
    ['+1234567890123456'],
    ['+0123456789'],
    ['+'],
  ])('returns null for the unusable number %s', (input) => {
    expect(toE164(input)).toBeNull();
  });

  it.each([[''], ['   '], [null], [undefined]])('returns null for the empty value %s', (input) => {
    expect(toE164(input)).toBeNull();
  });
});

describe('formatPhone', () => {
  it('formats a Brazilian mobile number with area code and hyphen', () => {
    expect(formatPhone('+5511999998888')).toBe('(11) 99999-8888');
  });

  it('formats a Brazilian landline number with area code and hyphen', () => {
    expect(formatPhone('+551133334444')).toBe('(11) 3333-4444');
  });

  it('keeps a foreign number with its country code apart from the rest', () => {
    expect(formatPhone('+351912345678')).toBe('+351 912345678');
  });

  it.each([[null], [undefined], ['']])('returns an empty string for %s', (input) => {
    expect(formatPhone(input)).toBe('');
  });

  it('round-trips with toE164 for Brazilian numbers', () => {
    expect(toE164(formatPhone('+5511999998888'))).toBe('+5511999998888');
    expect(toE164(formatPhone('+551133334444'))).toBe('+551133334444');
  });
});

describe('maskPhone', () => {
  it.each([
    ['', ''],
    ['abc', ''],
    ['1', '(1'],
    ['11', '(11'],
    ['119', '(11) 9'],
    ['119999', '(11) 9999'],
    ['1199999', '(11) 9999-9'],
    ['1133334444', '(11) 3333-4444'],
    ['11999998888', '(11) 99999-8888'],
    ['(11) 99999-8888', '(11) 99999-8888'],
    ['011999998888', '(11) 99999-8888'],
    ['5511999998888', '(11) 99999-8888'],
    ['+', '+'],
    ['+351 912 345 678', '+351 912 345 678'],
    ['+5511999998888', '+5511999998888'],
    ['119999988881', '119999988881'],
    ['(11) 99999-88881', '119999988881'],
    ['551199999888', '551199999888'],
    ['55119999988881', '55119999988881'],
  ])('masks "%s" as "%s"', (next, expected) => {
    expect(maskPhone(next)).toBe(expected);
  });

  it.each([
    ['at the end', '(11) 98765-43210'],
    ['in the middle', '(11) 987650-4321'],
  ])('ignores one extra digit typed %s of a complete number', (_position, next) => {
    expect(maskPhone(next, '(11) 98765-4321')).toBe('(11) 98765-4321');
  });

  it('returns the bare digits when more than one extra digit is pasted into a complete number', () => {
    expect(maskPhone('(11) 98765-432100', '(11) 98765-4321')).toBe('1198765432100');
  });

  it('lets a number typed with the country code 55 grow past 11 digits', () => {
    expect(maskPhone('(55) 11999-99888', '(55) 11999-9988')).toBe('551199999888');
  });
});
