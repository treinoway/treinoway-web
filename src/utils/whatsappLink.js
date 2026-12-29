import { toE164 } from './phone';

const WHATSAPP_BASE_URL = 'https://wa.me/';

// International digits of the number (same normalization as toE164); an unusable value keeps only its digits
const internationalDigitsOf = (phone) => {
  const e164 = toE164(phone);
  return e164 ? e164.slice(1) : String(phone ?? '').replace(/\D/g, '');
};

// wa.me link, with the encoded text when given; without a usable number it opens WhatsApp for the user to pick the contact
export const buildWhatsappUrl = (phone, text) => {
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `${WHATSAPP_BASE_URL}${internationalDigitsOf(phone)}${query}`;
};
