import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import PrescriptionLayout from './PrescriptionLayout';

const PATIENT = { id: 'p1', firstName: 'Luiza', lastName: 'Andrade', weightKg: 66 };
const PENDING = { status: 'published', hasUnpublishedChanges: true };

// Test helper: the layout element with the discard handler and, when given, the publishing flag.
const layoutElement = (onDiscard, publishingProps) => (
  <MemoryRouter initialEntries={['/nutritionist/patients/p1/plan/goals']}>
    <PrescriptionLayout step="goals" patient={PATIENT} plan={PENDING} title="Etapa" onDiscard={onDiscard} {...publishingProps}>
      <p>conteúdo</p>
    </PrescriptionLayout>
  </MemoryRouter>
);

// Test helper: renders the layout and returns the discard handler and a rerender with other publishing props.
const renderLayout = (publishingProps = {}) => {
  const onDiscard = vi.fn();
  const view = render(layoutElement(onDiscard, publishingProps));
  return { ...view, onDiscard, rerenderWith: (props) => view.rerender(layoutElement(onDiscard, props)) };
};

// Test helper: the discard action.
const discardButton = () => screen.getByRole('button', { name: 'Descartar alterações' });

describe('PrescriptionLayout: publishing prop on the discard action', () => {
  it('keeps "Descartar alterações" enabled when publishing is not passed', async () => {
    const user = userEvent.setup();
    const { onDiscard } = renderLayout();

    expect(discardButton()).toBeEnabled();
    await user.click(discardButton());

    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('keeps "Descartar alterações" enabled with publishing={false}', async () => {
    const user = userEvent.setup();
    const { onDiscard } = renderLayout({ publishing: false });

    expect(discardButton()).toBeEnabled();
    await user.click(discardButton());

    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('disables "Descartar alterações" while publishing and ignores clicks, keeping the pending Badge', async () => {
    const user = userEvent.setup();
    const { onDiscard } = renderLayout({ publishing: true });

    expect(discardButton()).toBeDisabled();
    expect(screen.getByText('Alterações não publicadas')).toBeInTheDocument();
    await user.click(discardButton());

    expect(onDiscard).not.toHaveBeenCalled();
  });

  it('re-enables the action once publishing ends', async () => {
    const user = userEvent.setup();
    const view = renderLayout({ publishing: true });
    expect(discardButton()).toBeDisabled();

    view.rerenderWith({ publishing: false });

    expect(discardButton()).toBeEnabled();
    await user.click(discardButton());
    expect(view.onDiscard).toHaveBeenCalledTimes(1);
  });

  it('does not disable the step navigation while publishing', () => {
    renderLayout({ publishing: true });

    expect(screen.getByRole('tab', { name: 'Prescrição simples' })).toBeEnabled();
  });
});
