import { breaksLongWords, mountFixture, unmountFixtures, viewportOf } from './cascade';

const MOBILE = viewportOf(375);
const LONG = 'maria.fernanda.albuquerque.silva@academiaexemplo.com.br';

// Markup copied from the screens named in AC13; each fixture's root is the card or table that holds the long text.
const FIXTURES = {
  managerOverviewMeta: {
    source: 'manager/pages/Overview.jsx TopTrainerRow',
    html: `<ul class="manager-overview__list"><li class="manager-overview__row"><span class="manager-overview__identity"><span class="manager-overview__name type-body-strong">Maria</span><span class="manager-overview__meta type-caption">${LONG}</span></span></li></ul>`,
    target: '.manager-overview__meta',
  },
  patientRowName: {
    source: 'components/nutrition/InviteRow.jsx',
    html: `<table class="data-table data-table--nutrition nutri-table"><tbody><tr><td><div class="patient-row__text"><span class="patient-row__name type-h4">${LONG}</span></div></td></tr></tbody></table>`,
    target: '.patient-row__name',
  },
  patientRowNameLink: {
    source: 'components/nutrition/PatientRow.jsx',
    html: `<table class="data-table data-table--nutrition nutri-table"><tbody><tr><td><div class="patient-row__identity"><div class="patient-row__text"><a class="patient-row__name" href="/x">${LONG}</a></div></div></td></tr></tbody></table>`,
    target: '.patient-row__name',
  },
  trainerCardMeta: {
    source: 'pages/Trainers.jsx TrainerCard',
    html: `<div class="card trainer-card"><div class="trainer-card__meta"><div class="trainer-card__meta-row"><svg></svg><span>${LONG}</span></div></div></div>`,
    target: '.trainer-card__meta-row > span',
  },
  infoValueStacked: {
    source: 'pages/Profile.jsx (info-stacked)',
    html: `<div class="profile-section"><div class="info-stacked"><div><span class="info-label">E-mail</span><span class="info-value">${LONG}</span></div></div></div>`,
    target: '.info-value',
  },
  infoValueList: {
    source: 'pages/trainer/TrainerProfile.jsx (info-list)',
    html: `<div class="card"><div class="info-list"><div><span class="info-label info-inline">Instagram:</span><span class="info-value">${LONG}</span></div></div></div>`,
    target: '.info-value',
  },
  cardTitle: {
    source: 'pages/trainer/StudentProtocols.jsx',
    html: `<div class="card"><div class="card-header"><span class="card-title">${LONG}</span><div class="card-header-actions"></div></div></div>`,
    target: '.card-title',
  },
};

describe('long words wrap in cards and lists at 375px (AC13)', () => {
  afterEach(() => unmountFixtures());

  it.each(Object.entries(FIXTURES))('%s breaks long words instead of widening its container', (name, fixture) => {
    const root = mountFixture(fixture.html);
    const element = root.querySelector(fixture.target);

    expect(element).not.toBeNull();
    expect(breaksLongWords(element, MOBILE, root)).toBe(true);
  });
});
