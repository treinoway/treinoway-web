import { cssRules, pxValue } from '../cssContract';

export const MOBILE_WIDTH_PX = 375;
export const TOUCH_TARGET_PX = 44;

const PSEUDO_ELEMENT = /::?(before|after)$/;
const FEATURE = /\(\s*([\w-]+)\s*(?::\s*([^)]+))?\)/g;

// True when one media feature (name/value) holds on a 375px touch phone.
function featureHolds(name, value) {
  const amount = parseFloat(value);
  if (name === 'min-width') return amount <= MOBILE_WIDTH_PX;
  if (name === 'max-width') return amount >= MOBILE_WIDTH_PX;
  if (name === 'hover' || name === 'any-hover') return value.trim() === 'none';
  if (name === 'pointer' || name === 'any-pointer') return value.trim() === 'coarse';
  if (name === 'orientation') return value.trim() === 'portrait';
  if (name === 'prefers-color-scheme') return value.trim() === 'light';
  return false;
}

// True when one comma-free media query list entry applies on a 375px touch phone.
function queryHolds(query) {
  const text = query.trim();
  if (/^not\b/.test(text) || /\bprint\b/.test(text)) return false;
  const features = [...text.matchAll(FEATURE)];
  return features.every(([, name, value = '']) => featureHolds(name.toLowerCase(), value.toLowerCase()));
}

// True when a rule's media context (null = no @media) applies on a 375px touch phone.
export function appliesOnMobile(media) {
  if (media === null || media === undefined) return true;
  if (media.startsWith('@container')) return false;
  return media.split(' and ').every((part) => part.split(',').some(queryHolds));
}

// Rough selector specificity as one comparable number (ids, then classes/attributes/pseudo-classes, then types).
export function specificity(selector) {
  const text = selector
    .replace(/:where\([^)]*\)/g, '')
    .replace(PSEUDO_ELEMENT, '')
    .replace(/:(not|is|has)\(/g, ' (');
  const ids = (text.match(/#[\w-]+/g) || []).length;
  const classes = (text.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) || []).length;
  const types = (text.replace(/\[[^\]]*\]/g, '').match(/(^|[\s>+~(])[a-zA-Z][\w-]*/g) || []).length;
  return ids * 10000 + classes * 100 + types;
}

// True when `element` matches `selector`; false for selectors jsdom cannot evaluate.
function safeMatches(element, selector) {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

// Folds one declaration into `winners` when it beats the current one (importance, specificity, source order).
function fold(winners, prop, rawValue, rank) {
  const important = /!important/i.test(rawValue);
  const value = rawValue.replace(/\s*!important/i, '').trim();
  const current = winners[prop];
  const beats = !current
    || (important && !current.important)
    || (important === current.important && (rank.spec > current.spec || (rank.spec === current.spec && rank.order >= current.order)));
  if (beats) winners[prop] = { value, important, ...rank };
}

// Resolves the declarations that win for `element` (or its ::before/::after when `pseudo` is set) on a 375px phone.
export function mobileStyle(element, { pseudo = null } = {}) {
  const winners = {};
  for (const rule of cssRules()) {
    if (!appliesOnMobile(rule.media)) continue;
    for (const selector of rule.selectors) {
      const pseudoMatch = PSEUDO_ELEMENT.exec(selector);
      if (pseudo ? pseudoMatch?.[1] !== pseudo : pseudoMatch) continue;
      const base = pseudo ? selector.replace(PSEUDO_ELEMENT, '') : selector;
      if (!safeMatches(element, base)) continue;
      const rank = { spec: specificity(selector), order: rule.order };
      Object.entries(rule.decls).forEach(([prop, value]) => fold(winners, prop, value, rank));
    }
  }
  return Object.fromEntries(Object.entries(winners).map(([prop, entry]) => [prop, entry.value]));
}

// Largest pixel size among the given properties of a resolved style (NaN-safe, 0 when none resolve).
function largestPx(style, props) {
  return Math.max(0, ...props.map((prop) => pxValue(style[prop])).filter(Number.isFinite));
}

// Tap-area height (px) of `element` on a phone: its own height/min-height, or a ::before/::after hit area.
export function tapHeight(element) {
  const own = largestPx(mobileStyle(element), ['height', 'min-height', 'block-size', 'min-block-size']);
  const before = largestPx(mobileStyle(element, { pseudo: 'before' }), ['height', 'min-height']);
  const after = largestPx(mobileStyle(element, { pseudo: 'after' }), ['height', 'min-height']);
  return Math.max(own, before, after);
}

// Tap-area width (px) of `element` on a phone: its own width/min-width, or a ::before/::after hit area.
export function tapWidth(element) {
  const own = largestPx(mobileStyle(element), ['width', 'min-width', 'inline-size', 'min-inline-size']);
  const before = largestPx(mobileStyle(element, { pseudo: 'before' }), ['width', 'min-width']);
  const after = largestPx(mobileStyle(element, { pseudo: 'after' }), ['width', 'min-width']);
  return Math.max(own, before, after);
}

// Mounts an HTML string into document.body and returns the element matching `selector`.
export function mountHtml(html, selector) {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.appendChild(host);
  return host.querySelector(selector);
}
