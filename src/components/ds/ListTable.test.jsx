import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../../test/libraryTable';
import ListTable, { ListTableRow } from './ListTable';

const COLUMNS = [
  { key: 'status', label: 'Status' },
  { key: 'amount', label: 'Valor' },
];

// Renders the given rows inside a ListTable with the test columns (overridable through tableProps).
const renderTable = (rows, tableProps = {}) =>
  renderWithRouter(
    <ListTable nameLabel="Aluno" columns={COLUMNS} {...tableProps}>
      {rows}
    </ListTable>,
  );

// Finds the body row whose accessible name contains the given text.
const getRow = (text) => screen.getByRole('row', { name: new RegExp(text) });

describe('ListTable', () => {
  it('renders a design-system table with name, columns and actions headers and one cell per header', () => {
    renderTable(
      <ListTableRow
        title="Maria Silva"
        cells={{ amount: 'R$ 99,90' }}
        rowMenuProps={{ ariaLabel: 'Ações de Maria Silva', onDelete: vi.fn() }}
      />,
    );

    const table = screen.getByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expect(table.closest('.table-card')).not.toBeNull();
    expectColumnHeaders(['Aluno', 'Status', 'Valor', 'Ações']);

    const row = getRow('Maria Silva');
    expectCellParity(row);
    within(row).getAllByRole('cell').forEach((cell) => expect(cell.tagName).toBe('TD'));
    expect(cellUnder(row, 'Aluno')).toHaveTextContent(/^Maria Silva$/);
    expect(cellUnder(row, 'Status')).toHaveTextContent(/^—$/);
    expect(cellUnder(row, 'Valor')).toHaveTextContent(/^R\$ 99,90$/);
    expect(within(cellUnder(row, 'Ações')).getByRole('button', { name: 'Ações de Maria Silva' })).toBeInTheDocument();
  });

  it('adds the trailing selection header and cell only when selectable', () => {
    renderTable(
      <ListTableRow title="Maria Silva" selectable selectAriaLabel="Selecionar Maria Silva" onToggleSelect={vi.fn()} />,
      { selectable: true },
    );

    expectColumnHeaders(['Aluno', 'Status', 'Valor', 'Ações', 'Selecionar']);
    const row = getRow('Maria Silva');
    expectCellParity(row);
    expect(within(cellUnder(row, 'Selecionar')).getByRole('checkbox', { name: 'Selecionar Maria Silva' })).toBeInTheDocument();
  });

  it('keeps the accessible name of a hiddenLabel column and hides its text like the actions header', () => {
    renderTable(<ListTableRow title="Maria Silva" cells={{ action: 'Marcar pago' }} />, {
      columns: [...COLUMNS, { key: 'action', label: 'Ação', hiddenLabel: true }],
    });

    expectColumnHeaders(['Aluno', 'Status', 'Valor', 'Ação', 'Ações']);
    const [, visibleHeader, , hiddenHeader, actionsHeader] = screen.getAllByRole('columnheader');
    const hiddenText = within(hiddenHeader).getByText('Ação');
    const actionsText = within(actionsHeader).getByText('Ações');

    expect(screen.getByText('Status')).toBe(visibleHeader);
    expect(hiddenText).not.toBe(hiddenHeader);
    expect(actionsText).not.toBe(actionsHeader);
    expect(hiddenText.className).not.toBe('');
    expect(hiddenText.className).toBe(actionsText.className);
    expect(cellUnder(getRow('Maria Silva'), 'Ação')).toHaveTextContent(/^Marcar pago$/);
  });
});

describe('ListTableRow lead and nameExtra', () => {
  it('renders lead before the title and nameExtra after the subtitle, all inside the name cell', () => {
    renderTable(
      <ListTableRow
        title="Maria Silva"
        subtitle="maria@example.com"
        lead={<span>MS</span>}
        nameExtra={<span>Sem rotina ativa</span>}
        cells={{ status: 'Ativo' }}
      />,
    );

    const row = getRow('Maria Silva');
    const nameCell = cellUnder(row, 'Aluno');
    const lead = within(nameCell).getByText('MS');
    const title = within(nameCell).getByText('Maria Silva');
    const subtitle = within(nameCell).getByText('maria@example.com');
    const extra = within(nameCell).getByText('Sem rotina ativa');

    expect(lead.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(title.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(subtitle.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText('MS')).toHaveLength(1);
    expect(screen.getAllByText('Sem rotina ativa')).toHaveLength(1);
    expectCellParity(row);
  });

  it('renders nameExtra under the title when there is no subtitle', () => {
    renderTable(<ListTableRow title="Maria Silva" nameExtra={<span>Sem rotina ativa</span>} />);

    const nameCell = cellUnder(getRow('Maria Silva'), 'Aluno');
    const title = within(nameCell).getByText('Maria Silva');
    const extra = within(nameCell).getByText('Sem rotina ativa');

    expect(title.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps lead and nameExtra out of the title button, whose aria-label still names the row', () => {
    renderTable(
      <ListTableRow
        title="Maria Silva"
        ariaLabel="Ver perfil de Maria Silva."
        onOpen={vi.fn()}
        lead={<span>MS</span>}
        nameExtra={<span>Sem rotina ativa</span>}
      />,
    );

    const button = screen.getByRole('button', { name: 'Ver perfil de Maria Silva.' });
    expect(button).toHaveTextContent(/^Maria Silva$/);
    expect(screen.getByRole('row', { name: 'Ver perfil de Maria Silva.' })).toContainElement(button);
  });

  it('opens once when lead or plain nameExtra content is clicked', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderTable(
      <ListTableRow
        title="Maria Silva"
        ariaLabel="Ver perfil de Maria Silva."
        onOpen={handleOpen}
        lead={<span>MS</span>}
        nameExtra={<span>Sem rotina ativa</span>}
      />,
    );

    await user.click(screen.getByText('MS'));
    expect(handleOpen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('Sem rotina ativa'));
    expect(handleOpen).toHaveBeenCalledTimes(2);
  });

  it('does not open when a button rendered inside a data cell is clicked', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    const handleAction = vi.fn();
    renderTable(
      <ListTableRow
        title="Maria Silva"
        ariaLabel="Ver perfil de Maria Silva."
        onOpen={handleOpen}
        cells={{ status: <button type="button" onClick={handleAction}>Marcar pago</button> }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Marcar pago' }));

    expect(handleAction).toHaveBeenCalledTimes(1);
    expect(handleOpen).not.toHaveBeenCalled();
  });
});

describe('ListTableRow muted and busy', () => {
  it('marks only the muted row with the muted modifier', () => {
    renderTable([
      <ListTableRow key="a" title="Maria Silva" muted />,
      <ListTableRow key="b" title="Ana Costa" />,
    ]);

    expect(getRow('Maria Silva')).toHaveClass('library-table__row--muted');
    expect(getRow('Ana Costa')).not.toHaveClass('library-table__row--muted');
  });

  it('sets aria-busy only on the busy row', () => {
    renderTable([
      <ListTableRow key="a" title="Maria Silva" busy />,
      <ListTableRow key="b" title="Ana Costa" />,
      <ListTableRow key="c" title="João Lima" busy={false} />,
    ]);

    expect(getRow('Maria Silva')).toHaveAttribute('aria-busy', 'true');
    expect(getRow('Ana Costa')).not.toHaveAttribute('aria-busy');
    expect(getRow('João Lima')).not.toHaveAttribute('aria-busy');
  });
});
