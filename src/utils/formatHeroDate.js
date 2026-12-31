const WEEKDAYS_PT_BR = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

const MONTHS_PT_BR = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/**
 * Formats the Dashboard hero eyebrow date label, e.g. "Segunda, 14 de julho".
 *
 * Returns null when the date is unavailable/invalid so the caller can omit
 * the eyebrow entirely instead of ever rendering "Invalid Date".
 *
 * @param {Date} [date] — injected for tests; defaults to "now".
 * @returns {string|null}
 */
const formatHeroDateLabel = (date = new Date()) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;

  const weekday = WEEKDAYS_PT_BR[date.getDay()];
  const day = date.getDate();
  const month = MONTHS_PT_BR[date.getMonth()];

  return `${weekday}, ${day} de ${month}`;
};

export default formatHeroDateLabel;
