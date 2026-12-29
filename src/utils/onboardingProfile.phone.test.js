import { describe, it, expect } from 'vitest';
import {
  computeMissingProfileFields,
  formatMissingFieldsSubtitle,
  PROFILE_FIELDS,
} from './onboardingProfile';

const completeWithoutPhone = {
  firstName: 'Ana',
  lastName: 'Silva',
  avatarUrl: 'https://cdn.example.com/ana.png',
};

describe('onboarding profile fields — phone', () => {
  it('gates the profile on the phone besides name, surname and avatar', () => {
    expect(PROFILE_FIELDS).toEqual(expect.arrayContaining(['firstName', 'lastName', 'avatar', 'phone']));
    expect(PROFILE_FIELDS).toHaveLength(4);
  });

  it('reports the phone as missing for a trainer with name, surname and avatar only', () => {
    expect(computeMissingProfileFields(completeWithoutPhone)).toEqual(['phone']);
  });

  it('reports the phone as missing when it is null or blank', () => {
    expect(computeMissingProfileFields({ ...completeWithoutPhone, phone: null })).toEqual(['phone']);
    expect(computeMissingProfileFields({ ...completeWithoutPhone, phone: '   ' })).toEqual(['phone']);
  });

  it('reports nothing missing once the phone is set', () => {
    expect(computeMissingProfileFields({ ...completeWithoutPhone, phone: '+5511999998888' })).toEqual([]);
  });

  it('lists the phone among every missing field for an empty payload', () => {
    expect(computeMissingProfileFields(null)).toContain('phone');
  });

  it('names the phone "telefone" in the missing-fields subtitle', () => {
    expect(formatMissingFieldsSubtitle(['phone'])).toMatch(/^Falta: telefone$/i);
    expect(formatMissingFieldsSubtitle(['avatar', 'phone'])).toMatch(/^Falta: foto e telefone$/i);
  });
});
