import { describe, it, expect } from 'vitest';
import { toE164, formatPhone } from './phone';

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
