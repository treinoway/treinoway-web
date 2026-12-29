export const formatDateForDisplay = (dateValue) => {
  if (!dateValue) return '-';

  if (typeof dateValue === 'string') {
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
    if (dateOnlyMatch) {
      const [, year, month, day] = dateOnlyMatch;
      return `${day}/${month}/${year}`;
    }
  }

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  return parsedDate.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
};

/**
 * Formats a DateTime (ISO timestamp / Date) as dd/mm/aaaa in the viewer's local
 * timezone. Use for `createdAt`/`submittedAt`-style fields; date-only fields
 * belong to `formatDateForDisplay`.
 */
export const formatDateTimeForDisplay = (dateValue) => {
  if (!dateValue) return '-';

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  return parsedDate.toLocaleDateString('pt-BR');
};

// Formats a DateTime as dd/mm (no year) in the viewer's local timezone; "-" when missing or invalid
export const formatDayMonthForDisplay = (dateValue) => {
  if (!dateValue) return '-';

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  return parsedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};

/**
 * Formats a DateTime as HH:mm in the viewer's local timezone; "-" when missing
 * or invalid.
 */
export const formatTimeForDisplay = (dateValue) => {
  if (!dateValue) return '-';

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  return parsedDate.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Calendar day of an instant in the viewer's local timezone, as "YYYY-MM-DD".
const toLocalDateOnly = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

// True when a "YYYY-MM-DD" text names a day that exists in the calendar ("2027-02-30" and "2027-13-01" do not).
const isRealDateOnly = (dateOnly) => {
  const parsedDate = new Date(`${dateOnly}T00:00:00.000Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().startsWith(dateOnly);
};

// True when a date-only value ("YYYY-MM-DD") is a real day that falls after the viewer's local day; false for anything else.
export const isAfterLocalToday = (dateOnly, now = new Date()) => {
  if (typeof dateOnly !== 'string' || !DATE_ONLY_PATTERN.test(dateOnly)) return false;
  if (!isRealDateOnly(dateOnly)) return false;
  return dateOnly > toLocalDateOnly(now);
};

// Year, month and day (zero-padded texts) of an instant on its calendar day in the given IANA time zone, whatever the zone of the machine.
const getDatePartsInTimeZone = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });
  const parts = formatter.formatToParts(date);
  const readPart = (type) => parts.find((part) => part.type === type).value;
  return { year: readPart('year'), month: readPart('month'), day: readPart('day') };
};

// Formats an instant as dd/mm/aaaa on its calendar day in the given IANA time zone, whatever the zone of the machine; "-" when missing or invalid.
export const formatDateInTimeZone = (dateValue, timeZone) => {
  if (!dateValue) return '-';

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  const { year, month, day } = getDatePartsInTimeZone(parsedDate, timeZone);
  return `${day}/${month}/${year}`;
};

// Formats an instant as HH:mm (24 hours) in the given IANA time zone, whatever the zone of the machine; "-" when missing or invalid.
export const formatTimeInTimeZone = (dateValue, timeZone) => {
  if (!dateValue) return '-';

  const parsedDate = new Date(dateValue);
  if (Number.isNaN(parsedDate.getTime())) return '-';

  return parsedDate.toLocaleTimeString('pt-BR', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
};

// True when a date-only value ("YYYY-MM-DD") is a real day that falls after the current day in the given IANA time zone; false for anything else.
export const isAfterTodayInTimeZone = (dateOnly, timeZone, now = new Date()) => {
  if (typeof dateOnly !== 'string' || !DATE_ONLY_PATTERN.test(dateOnly)) return false;
  if (!isRealDateOnly(dateOnly)) return false;
  const { year, month, day } = getDatePartsInTimeZone(now, timeZone);
  return dateOnly > `${year}-${month}-${day}`;
};
