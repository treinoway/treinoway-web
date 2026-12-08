import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import UpgradeModal from './UpgradeModal';
import { makeCatalogPlan } from '../../test/platformPlanFixtures';

const DS = { Modal: 'ds-modal' };

// Renders the modal for a trainer who hit the cap of 30, offering PLATINUM unless told otherwise.
const renderUpgrade = (props = {}) => {
  const onClose = vi.fn();
  const onUpgrade = vi.fn();
  render(<UpgradeModal plan={makeCatalogPlan('PLATINUM')} cap={30} onClose={onClose} onUpgrade={onUpgrade} {...props} />);
  return { onClose, onUpgrade, dialog: screen.getByRole('dialog') };
};

describe('UpgradeModal', () => {
  it('is a dialog that states the cap the trainer reached', () => {
    const { dialog } = renderUpgrade();

    expect(dialog).toHaveAccessibleName('Você chegou a 30 alunos ativos');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveClass(DS.Modal);
  });

  it('names the next plan, its monthly price and how many students it allows', () => {
    const { dialog } = renderUpgrade();

    expect(dialog).toHaveTextContent('Platinum');
    expect(dialog).toHaveTextContent(/R\$ 99,90\s*por mês/);
    expect(dialog).toHaveTextContent('Até 100 alunos ativos');
  });

  it('shows the price this trainer pays when the founder price applies', () => {
    const { dialog } = renderUpgrade({ plan: makeCatalogPlan('PLATINUM', { founder: true }) });

    expect(dialog).toHaveTextContent(/R\$ 59,90\s*por mês/);
  });

  it('names Starter and its price for a trainer leaving the free plan', () => {
    const { dialog } = renderUpgrade({ plan: makeCatalogPlan('STARTER'), cap: 3 });

    expect(dialog).toHaveAccessibleName('Você chegou a 3 alunos ativos');
    expect(dialog).toHaveTextContent('Starter');
    expect(dialog).toHaveTextContent(/R\$ 19,90\s*por mês/);
    expect(dialog).toHaveTextContent('Até 10 alunos ativos');
    expect(within(dialog).getByRole('button', { name: 'Mudar para Starter' })).toBeInTheDocument();
  });

  it('describes an unlimited plan without a number', () => {
    const { dialog } = renderUpgrade({ plan: makeCatalogPlan('DIAMOND'), cap: 100 });

    expect(dialog).toHaveTextContent('Diamond');
    expect(dialog).toHaveTextContent('Alunos ativos ilimitados');
  });

  it('calls onUpgrade from its only primary button, named after the plan', async () => {
    const user = userEvent.setup();
    const { dialog, onUpgrade, onClose } = renderUpgrade();

    const upgrade = within(dialog).getByRole('button', { name: 'Mudar para Platinum' });
    expect(upgrade).toHaveClass('btn', 'btn--primary');
    expect(dialog.querySelectorAll('.btn--primary')).toHaveLength(1);

    await user.click(upgrade);

    expect(onUpgrade).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes from "Agora não" without upgrading', async () => {
    const user = userEvent.setup();
    const { dialog, onUpgrade, onClose } = renderUpgrade();

    const dismiss = within(dialog).getByRole('button', { name: 'Agora não' });
    expect(dismiss).toHaveClass('btn--secondary');
    await user.click(dismiss);

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUpgrade).not.toHaveBeenCalled();
  });

  it('closes from the "Fechar" icon button and from Escape', async () => {
    const user = userEvent.setup();
    const { dialog, onClose } = renderUpgrade();

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
