import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '../test-utils';
import { declsFor } from '../cssContract';
import { TOUCH_TARGET_PX, mobileStyle, mountHtml, tapHeight, tapWidth } from './mobileCascade';
import OneTimeBanner from '../../components/OneTimeBanner';
import AnamnesisPreviewModal from '../../components/AnamnesisPreviewModal';
import DurationUnitToggle from '../../components/DurationUnitToggle';
import SessionSetsTable from '../../components/SessionSetsTable';
import RoutineSummaryStrip from '../../components/routineBuilder/RoutineSummaryStrip';
import AnamnesisEditorHeader from '../../components/anamnesis/AnamnesisEditorHeader';
import BrandingDismissibleBanner from '../../pages/trainer/BrandingDismissibleBanner';
import BrandingAssetUpload from '../../pages/trainer/BrandingAssetUpload';

const ANAMNESIS = {
  id: 'a1',
  title: 'Anamnese de Saúde',
  sections: [{ id: 's1', title: 'Histórico', order: 0, questions: [] }],
};

// True when a resolved value is a gradient (mask or background).
const isGradient = (value) => /gradient\(/.test(value ?? '');

// True when `element` shows an edge fade on a phone: a gradient mask, or a gradient ::before/::after overlay.
const hasEdgeFade = (element) => {
  const own = mobileStyle(element);
  if (isGradient(own['mask-image']) || isGradient(own['-webkit-mask-image']) || isGradient(own.mask) || isGradient(own['-webkit-mask'])) return true;
  return ['before', 'after'].some((pseudo) => {
    const style = mobileStyle(element, { pseudo });
    const visible = style.content !== undefined && style.content !== 'none' && style.display !== 'none';
    return visible && (isGradient(style.background) || isGradient(style['background-image']));
  });
};

// Asserts `element` is at least 44px tall on a phone (and 44px wide when `square`).
const expectTouchTarget = (element, { square = false } = {}) => {
  expect(tapHeight(element)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
  if (square) expect(tapWidth(element)).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
};

// Nearest ancestor of `from` that also contains `other`.
const commonAncestor = (from, other) => {
  let node = from.parentElement;
  while (node && !node.contains(other)) node = node.parentElement;
  return node;
};

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('AC27 — tap targets are at least 44px on a phone', () => {
  it('.btn-back (StudentProtocols, StudentAnamneses, AnamnesisResponseDetail)', () => {
    expectTouchTarget(mountHtml('<div class="main-content-inner"><button class="btn-back">Voltar</button></div>', '.btn-back'));
  });

  it('the OneTimeBanner dismiss button', () => {
    render(<OneTimeBanner storageKey="test.banner" text="Aviso" />);

    expectTouchTarget(screen.getByRole('button', { name: 'Fechar aviso' }), { square: true });
  });

  it('the legacy .bottom-sheet-close button', () => {
    const close = mountHtml(
      `<div class="overlay"><div class="bottom-sheet"><div class="bottom-sheet-header">
         <h2 class="bottom-sheet-title">Título</h2><button class="bottom-sheet-close" aria-label="Fechar">x</button>
       </div></div></div>`,
      '.bottom-sheet-close',
    );

    expectTouchTarget(close, { square: true });
  });

  it('the AnamnesisPreviewModal close button', () => {
    render(<AnamnesisPreviewModal anamnesis={ANAMNESIS} open onClose={vi.fn()} />);

    expectTouchTarget(screen.getByRole('button', { name: 'Fechar pré-visualização' }), { square: true });
  });

  it('the Branding onboarding banner close button', () => {
    render(<BrandingDismissibleBanner onHowItWorks={vi.fn()} onDismiss={vi.fn()} />);

    expectTouchTarget(screen.getByRole('button', { name: 'Fechar' }), { square: true });
  });

  it('the Branding asset "Trocar" button', () => {
    render(
      <BrandingAssetUpload label="Logo" description="PNG" currentUrl="https://example.com/logo.png" onFileSelect={vi.fn()} aspect="square" isUploading={false} />,
    );

    expectTouchTarget(screen.getByRole('button', { name: /Trocar/ }));
  });

  it('the Branding info button', () => {
    const info = mountHtml(
      `<div class="page-header-title-row"><h1>Sua Marca</h1>
         <button type="button" class="branding-info-btn" aria-label="Informações sobre personalização">i</button></div>`,
      '.branding-info-btn',
    );

    expectTouchTarget(info, { square: true });
  });

  it('the RoutineBuilder summary day pills', () => {
    render(
      <RoutineSummaryStrip trainings={[{ id: 't1', name: 'Treino A', weekDay: 'monday', exercises: [] }]} onSelectTraining={vi.fn()} />,
    );

    expectTouchTarget(screen.getByRole('button', { name: 'Seg' }));
  });

  it('the RoutineBuilder training weekday chip', () => {
    const chip = mountHtml(
      `<div class="training-item-meta accordion-meta"><div class="weekday-chip-wrap">
         <button type="button" class="weekday-chip weekday-chip--set">Segunda</button></div></div>`,
      '.weekday-chip',
    );

    expectTouchTarget(chip);
  });

  it('the duration unit toggle options', () => {
    render(<DurationUnitToggle value="seg" onChange={vi.fn()} />);

    expectTouchTarget(screen.getByRole('radio', { name: 'seg' }), { square: true });
    expectTouchTarget(screen.getByRole('radio', { name: 'min' }), { square: true });
  });
});

describe('AC28 — cosmetic fixes on a phone', () => {
  it('SessionSetsTable keeps "RPE n" inline next to the reps', () => {
    render(<SessionSetsTable setLogs={[{ id: 'set-1', setNumber: 1, load: 70, repetitions: 10, rpe: 7, completed: true, notes: null }]} />);

    expect(mobileStyle(screen.getByText('RPE 7')).display).toMatch(/^inline/);
  });

  it('.card-header wraps so long titles push actions to the next line', () => {
    expect(declsFor('.card-header')['flex-wrap']).toBe('wrap');
  });

  it('the anamnesis editor header keeps the ⋮ menu on the button row', () => {
    render(
      <AnamnesisEditorHeader anamnesis={{ id: 'a1', title: 'Anamnese', version: 1, isGeneral: false }} hasSections onPreview={vi.fn()} onAssign={vi.fn()} onFork={vi.fn()} onCopy={vi.fn()} />,
    );
    const preview = screen.getByRole('button', { name: 'Pré-visualizar' });
    const send = screen.getByRole('button', { name: 'Enviar para alunos' });
    const row = commonAncestor(screen.getByRole('button', { name: 'Mais ações da anamnese' }), preview);

    expect(mobileStyle(row)['flex-wrap'] ?? 'nowrap').toBe('nowrap');
    expect(mobileStyle(preview)['min-width']).toBe('0');
    expect(mobileStyle(send)['min-width']).toBe('0');
  });

  it('.trainer-card keeps its column layout (no later align-items: center override)', () => {
    const style = mobileStyle(mountHtml('<div class="card trainer-card"><div class="trainer-card__header"></div></div>', '.trainer-card'));

    expect(style['flex-direction']).toBe('column');
    expect(style['align-items']).not.toBe('center');
  });

  it.each([
    ['.segmented', '<div class="segmented" role="tablist"><button class="segmented-item">A</button></div>'],
    ['.ds-tabs', '<div class="ds-tabs" role="tablist"><button class="ds-tabs__tab">A</button></div>'],
    ['.builder-identity-strip', '<div class="builder-shell"><div class="builder-identity-strip"></div></div>'],
    ['.dossier-stepper', '<div class="dossier-shell"><nav class="dossier-stepper"></nav></div>'],
    ['.manager-nav', '<div class="manager-body"><nav class="manager-nav"><ul class="manager-nav__list"></ul></nav></div>'],
  ])('horizontally scrolling strip %s shows an edge fade', (selector, html) => {
    expect(hasEdgeFade(mountHtml(html, selector))).toBe(true);
  });

  it('a wrapping Segmented (.segmented--wrap) has no edge fade since nothing scrolls', () => {
    const wrapped = mountHtml('<div class="segmented segmented--wrap" role="tablist"></div>', '.segmented');

    expect(hasEdgeFade(mountHtml('<div class="segmented" role="tablist"></div>', '.segmented'))).toBe(true);
    expect(hasEdgeFade(wrapped)).toBe(false);
  });

  it('html sets -webkit-text-size-adjust: 100%', () => {
    expect(mobileStyle(document.documentElement)['-webkit-text-size-adjust']).toBe('100%');
  });

  it('.loading-screen inside the Layout content does not force a full viewport height', () => {
    const loading = mountHtml(
      `<div class="app-layout"><main class="main-content"><div class="main-content-inner">
         <div class="loading-screen"><span class="loading-text">Carregando...</span></div></div></main></div>`,
      '.loading-screen',
    );
    const style = mobileStyle(loading);

    expect(style['min-height'] ?? '').not.toMatch(/100[dsl]?vh/);
    expect(style.height ?? '').not.toMatch(/100[dsl]?vh/);
  });
});
