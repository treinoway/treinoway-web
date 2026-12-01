import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '../../test/test-utils';
import PaymentRow from './PaymentRow';
import { useAuth } from '../../contexts/AuthContext';
import { TRAINER_ONLY, authAs, overduePayment, pinFinanceClock, voidPayment } from '../../test/financeFixtures';

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

// Builds a fresh set of row handler mocks.
const handlers = () => ({
  onMarkPaid: vi.fn(),
  onMarkPaidOnDate: vi.fn(),
  onEdit: vi.fn(),
  onRevert: vi.fn(),
  onVoid: vi.fn(),
});

const ALL_MENU_ITEMS = [
  'Marcar pago em outra data…',
  'Editar cobrança',
  'Anular cobrança',
  'Voltar para pendente',
  'Registrar pagamento…',
];

/** Menu items present, in DOM order (queried by role + name). */
const menuItemNames = () => ALL_MENU_ITEMS
  .map((name) => screen.queryByRole('button', { name }))
  .filter(Boolean)
  .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  .map((button) => button.textContent);

/** Renders the row inside a router, as its pages do. */
const renderRow = (ui) => render(ui, { wrapper: MemoryRouter });

describe('PaymentRow', () => {
  beforeEach(() => {
    pinFinanceClock();
    vi.mocked(useAuth).mockReturnValue(authAs(TRAINER_ONLY));
  });
  afterEach(() => vi.useRealTimers());

  describe('history variant', () => {
    it('uses the cycle period as title, shows notes, has no student link and no "Ver histórico"', async () => {
      const user = userEvent.setup();
      renderRow(
        <PaymentRow
          payment={overduePayment({ notes: 'Pix combinado' })}
          variant="history"
          {...handlers()}
        />,
      );

      expect(screen.getByText('01/10 – 31/10/2026')).toBeInTheDocument();
      expect(screen.getByText('Obs.: Pix combinado')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Marcar pago: cobrança de 01/10' })).toBeInTheDocument();

      expect(screen.queryByRole('link')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 01/10' }));
      expect(screen.queryByRole('button', { name: /Ver histórico/ })).not.toBeInTheDocument();
    });

    it('anulada rows only offer "Registrar pagamento…"', async () => {
      const user = userEvent.setup();
      const props = handlers();
      renderRow(<PaymentRow payment={voidPayment()} variant="history" {...props} />);

      expect(screen.getByText('Anulada')).toBeInTheDocument();
      expect(screen.getByText('Venc. 01/10')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Ações da cobrança de 01/10' }));
      expect(menuItemNames()).toEqual(['Registrar pagamento…']);
      await user.click(screen.getByRole('button', { name: 'Registrar pagamento…' }));
      expect(props.onMarkPaidOnDate).toHaveBeenCalled();
    });
  });
});
