import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import PlanHero from './PlanHero';
import { buildPatientRow } from '../../test/nutritionFixtures';

const PENDING = { status: 'published', hasUnpublishedChanges: true };

// Test helper: the hero element with the discard handler and the given props.
const heroElement = (handlers, props = {}) => (
  <PlanHero
    patient={buildPatientRow()}
    plan={PENDING}
    statusLines={['Alterações não publicadas']}
    publishing={false}
    {...handlers}
    {...props}
  >
    <p>slot</p>
  </PlanHero>
);

// Test helper: renders the hero and returns its handlers and rerender.
const renderHero = (props = {}) => {
  const handlers = { onSaveDraft: vi.fn(), onPublish: vi.fn(), onDiscard: vi.fn() };
  const { rerender } = render(heroElement(handlers, props));
  return { ...handlers, rerenderWith: (next) => rerender(heroElement(handlers, next)) };
};

describe('PlanHero: discard unpublished changes', () => {
  it('shows "Descartar alterações" as a .btn next to "Salvar rascunho" when a published plan has pending changes', () => {
    renderHero();
    const hero = screen.getByRole('region', { name: 'Paciente' });
    const discard = within(hero).getByRole('button', { name: 'Descartar alterações' });
    const saveDraft = within(hero).getByRole('button', { name: 'Salvar rascunho' });

    expect(discard).toHaveClass('btn');
    expect(discard).not.toHaveClass('btn--primary');
    expect(discard.parentElement).toBe(saveDraft.parentElement);
    expect(discard).toBeEnabled();
  });

  it('calls onDiscard when clicked (the page owns the confirmation)', async () => {
    const user = userEvent.setup();
    const handlers = renderHero();

    await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));

    expect(handlers.onDiscard).toHaveBeenCalledTimes(1);
    expect(handlers.onSaveDraft).not.toHaveBeenCalled();
    expect(handlers.onPublish).not.toHaveBeenCalled();
  });

  it.each([
    ['a draft never published', { status: 'draft', hasUnpublishedChanges: false }],
    ['a draft flagged as changed', { status: 'draft', hasUnpublishedChanges: true }],
    ['a published plan without pending changes', { status: 'published', hasUnpublishedChanges: false }],
  ])('does not offer the discard for %s', (_label, plan) => {
    const hero = renderHero();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();

    hero.rerenderWith({ plan, statusLines: [] });

    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toBeInTheDocument();
  });
});
