const BRAZIL_COUNTRY_CODE = '55';
const BRAZIL_LOCAL_LENGTHS = [10, 11];
const E164_DIGITS = /^[1-9]\d{7,14}$/;
const ONE_DIGIT_COUNTRY_CODES = new Set(['1', '7']);
const TWO_DIGIT_COUNTRY_CODES = new Set([
  '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47', '48', '49',
  '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62', '63', '64', '65', '66',
  '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98',
]);

/**
 * Phone typed by the user in E.164 (`+5511999998888`), or null when it is empty or unusable.
 * @param {string|null|undefined} input - with "+" the typed country code is kept; without it, area code + 8 or 9 digits gains +55.
 * @returns {string|null}
 */
export const toE164 = (input) => {
  const raw = String(input ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (raw.startsWith('+')) return E164_DIGITS.test(digits) ? `+${digits}` : null;
  const local = digits.replace(/^0+/, '');
  return BRAZIL_LOCAL_LENGTHS.includes(local.length) ? `+${BRAZIL_COUNTRY_CODE}${local}` : null;
};

// Length of the ITU country code that starts the international digits (1, 2 or 3).
const countryCodeLength = (digits) => {
  if (ONE_DIGIT_COUNTRY_CODES.has(digits.slice(0, 1))) return 1;
  if (TWO_DIGIT_COUNTRY_CODES.has(digits.slice(0, 2))) return 2;
  return 3;
};

// "(11) 99999-8888" for the national part of a Brazilian number (area code + 8 or 9 digits).
const formatBrazilianNumber = (national) => {
  const areaCode = national.slice(0, 2);
  const subscriber = national.slice(2);
  return `(${areaCode}) ${subscriber.slice(0, -4)}-${subscriber.slice(-4)}`;
};

/**
 * Display form of an E.164 phone: Brazilian numbers as "(11) 99999-8888", others as "+351 912345678".
 * @param {string|null|undefined} e164 - phone in E.164; any other text is returned untouched.
 * @returns {string} empty string when there is no phone.
 */
export const formatPhone = (e164) => {
  if (!e164) return '';
  if (!e164.startsWith('+')) return e164;
  const digits = e164.slice(1);
  const national = digits.slice(BRAZIL_COUNTRY_CODE.length);
  if (digits.startsWith(BRAZIL_COUNTRY_CODE) && BRAZIL_LOCAL_LENGTHS.includes(national.length)) {
    return formatBrazilianNumber(national);
  }
  const codeLength = countryCodeLength(digits);
  return `+${digits.slice(0, codeLength)} ${digits.slice(codeLength)}`;
};

// Local Brazilian digits of a typed phone: no separators, leading zeros or 55 of a full mobile number.
const toLocalDigits = (text) => {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  const hasCountryCode = digits.length === 13 && digits.startsWith(BRAZIL_COUNTRY_CODE);
  return hasCountryCode ? digits.slice(BRAZIL_COUNTRY_CODE.length) : digits;
};

// Brazilian mask for up to 11 digits, complete or still being typed.
const maskLocalDigits = (digits) => {
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  const prefixEnd = digits.length === 11 ? 7 : 6;
  const masked = `(${digits.slice(0, 2)}) ${digits.slice(2, prefixEnd)}`;
  return digits.length > prefixEnd ? `${masked}-${digits.slice(prefixEnd)}` : masked;
};

/**
 * Phone field text after an edit, masked as "(11) 99999-8888" while typing; numbers starting with "+" stay as typed.
 * @param {string} next - text after the edit.
 * @param {string} [previous] - text before the edit; one extra digit on a complete number returns it unchanged.
 * @returns {string} bare digits, never truncated, when there are too many for the mask.
 */
export const maskPhone = (next, previous = '') => {
  if (next.trimStart().startsWith('+')) return next;
  const digits = toLocalDigits(next);
  if (digits.length <= 11) return maskLocalDigits(digits);
  const isExtraKeystroke = toLocalDigits(previous).length === 11 && next.length === previous.length + 1;
  return isExtraKeystroke && !digits.startsWith(BRAZIL_COUNTRY_CODE) ? previous : digits;
};
