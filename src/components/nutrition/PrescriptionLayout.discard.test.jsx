import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import PrescriptionLayout from './PrescriptionLayout';

const PATIENT = { id: 'p1', firstName: 'Luiza', lastName: 'Andrade', weightKg: 66 };
const PENDING = { status: 'published', hasUnpublishedChanges: true };

// Test helper: the layout element of a step with the given plan and discard handler.
const layoutElement = ({ step = 'goals', plan = PENDING, onDiscard }) => (
  <MemoryRouter initialEntries={[`/nutritionist/patients/p1/plan/${step}`]}>
    <PrescriptionLayout step={step} patient={PATIENT} plan={plan} title="Etapa" onDiscard={onDiscard}>
      <p>conteúdo</p>
    </PrescriptionLayout>
  </MemoryRouter>
);

// Test helper: renders the layout and returns the discard handler and a rerender with another plan.
const renderLayout = (options = {}) => {
  const onDiscard = vi.fn();
  const view = render(layoutElement({ ...options, onDiscard }));
  return { ...view, onDiscard, rerenderWith: (plan) => view.rerender(layoutElement({ ...options, plan, onDiscard })) };
};

describe('PrescriptionLayout: discard unpublished changes', () => {
  it.each(['goals', 'menu', 'guidance'])('on %s shows "Descartar alterações" together with the "Alterações não publicadas" Badge', (step) => {
    const { container } = renderLayout({ step });
    const badge = container.querySelector('.badge');
    const discard = screen.getByRole('button', { name: 'Descartar alterações' });

    expect(badge).not.toBeNull();
    expect(badge).toHaveTextContent('Alterações não publicadas');
    expect(badge).toHaveClass('badge--warning');
    expect(discard).toHaveClass('btn');
    expect(badge.parentElement).toContainElement(discard);
  });

  it('calls onDiscard when clicked (the page owns the confirmation)', async () => {
    const user = userEvent.setup();
    const { onDiscard } = renderLayout();

    await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));

    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a draft never published', { status: 'draft', hasUnpublishedChanges: false }],
    ['a draft flagged as changed', { status: 'draft', hasUnpublishedChanges: true }],
    ['a published plan without pending changes', { status: 'published', hasUnpublishedChanges: false }],
  ])('does not offer the discard for %s', (_label, plan) => {
    const view = renderLayout();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();

    view.rerenderWith(plan);

    expect(screen.queryByRole('button', { name: 'Descartar alterações' })).not.toBeInTheDocument();
  });

  it('drops the Badge and the action once the plan comes back published and clean', () => {
    const view = renderLayout();
    expect(screen.getByRole('button', { name: 'Descartar alterações' })).toBeInTheDocument();

    view.rerenderWith({ status: 'published', hasUnpublishedChanges: false });

    expect(view.container.querySelector('.badge')).toBeNull();
    expect(screen.queryByText('Alterações não publicadas')).not.toBeInTheDocument();
  });
});
