import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../test/libraryTable';
import LibraryList, { LibraryListRow } from './LibraryList';

const COLUMNS = [
  { key: 'type', label: 'Tipo' },
  { key: 'duration', label: 'Duração' },
];

// Renders the given rows inside a LibraryList with the test columns (overridable through listProps).
const renderList = (rows, listProps = {}) =>
  renderWithRouter(
    <LibraryList nameLabel="Rotina" columns={COLUMNS} {...listProps}>
      {rows}
    </LibraryList>,
  );

// Finds the body row whose accessible name contains the given title.
const getRow = (title) => screen.getByRole('row', { name: new RegExp(title) });

describe('LibraryList table', () => {
  it('renders a design-system table inside a table card', () => {
    renderList(<LibraryListRow title="Item A" />);

    const table = screen.getByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expect(table.closest('.table-card')).not.toBeNull();
  });

  it('renders the headers in order: name, columns, actions', () => {
    renderList(<LibraryListRow title="Item A" />);

    expectColumnHeaders(['Rotina', 'Tipo', 'Duração', 'Ações']);
    expect(screen.queryByRole('columnheader', { name: 'Selecionar' })).not.toBeInTheDocument();
  });

  it('adds a trailing selection header when selectable', () => {
    renderList(<LibraryListRow title="Item A" />, { selectable: true });

    expectColumnHeaders(['Rotina', 'Tipo', 'Duração', 'Ações', 'Selecionar']);
  });

  it('renders only the name and actions headers when no columns are given', () => {
    renderWithRouter(
      <LibraryList nameLabel="Técnica">
        <LibraryListRow title="Item A" />
      </LibraryList>,
    );

    expectColumnHeaders(['Técnica', 'Ações']);
    expectCellParity(getRow('Item A'));
  });

  it('renders one body row per child, after the header row', () => {
    renderList([
      <LibraryListRow key="a" title="Item A" />,
      <LibraryListRow key="b" title="Item B" />,
    ]);

    const [head, body] = within(screen.getByRole('table')).getAllByRole('rowgroup');
    expect(within(head).getAllByRole('row')).toHaveLength(1);
    expect(within(head).getAllByRole('columnheader')).toHaveLength(4);
    const bodyRows = within(body).getAllByRole('row');
    expect(bodyRows).toHaveLength(2);
    expect(bodyRows[0]).toHaveTextContent('Item A');
    expect(bodyRows[1]).toHaveTextContent('Item B');
  });
});

describe('LibraryList empty states', () => {
  it('shows default empty message and no table when children is an empty array', () => {
    renderList([]);
    expect(screen.getByText('Nenhum item encontrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows custom empty message', () => {
    renderList([], { emptyMessage: 'Sem resultados para essa busca' });
    expect(screen.getByText('Sem resultados para essa busca')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows empty message when children is null', () => {
    renderList(null);
    expect(screen.getByText('Nenhum item encontrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows no-results state and no table when isNoResults is true', () => {
    renderList([], { isNoResults: true, emptyMessage: 'Nenhuma rotina encontrada', selectable: true });
    expect(screen.getByRole('heading', { name: 'Sem resultados' })).toBeInTheDocument();
    expect(screen.getByText('Nenhuma rotina encontrada')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
  });

  it('filters out falsy children when determining emptiness', () => {
    renderList([null, false, undefined]);
    expect(screen.getByText('Nenhum item encontrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('treats a nested empty array (an empty map) as no rows', () => {
    renderList([false, []]);
    expect(screen.getByText('Nenhum item encontrado')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('LibraryListRow cells', () => {
  it('renders the title as plain text in the first cell when onOpen is not provided', () => {
    renderList(<LibraryListRow title="Treino A" />);

    const row = getRow('Treino A');
    expect(cellUnder(row, 'Rotina')).toHaveTextContent(/^Treino A$/);
    expect(within(row).queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders the subtitle under the title, in the first cell', () => {
    renderList(<LibraryListRow title="Treino A" subtitle="Rascunho salvo há 2 min" />);

    const nameCell = cellUnder(getRow('Treino A'), 'Rotina');
    expect(within(nameCell).getByText('Treino A')).toBeInTheDocument();
    expect(within(nameCell).getByText('Rascunho salvo há 2 min')).toBeInTheDocument();
  });

  it('renders each cell under its column, in column order regardless of key order', () => {
    renderList(
      <LibraryListRow
        title="Treino A"
        cells={{ duration: '12 semanas', type: <span>Força</span> }}
      />,
    );

    const cells = within(getRow('Treino A')).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent(/^Treino A$/);
    expect(cells[1]).toHaveTextContent(/^Força$/);
    expect(cells[2]).toHaveTextContent(/^12 semanas$/);
  });

  it('ignores cells whose key is not a column of the list', () => {
    renderList(<LibraryListRow title="Treino A" cells={{ type: 'Força', unknown: 'Fantasma' }} />);

    expect(screen.queryByText('Fantasma')).not.toBeInTheDocument();
    expectCellParity(getRow('Treino A'));
  });

  it('renders "—" for a missing cell', () => {
    renderList(<LibraryListRow title="Treino A" cells={{ type: 'Força' }} />);

    const row = getRow('Treino A');
    expect(cellUnder(row, 'Tipo')).toHaveTextContent(/^Força$/);
    expect(cellUnder(row, 'Duração')).toHaveTextContent(/^—$/);
  });

  it('renders "—" in every data column when cells is omitted', () => {
    renderList(<LibraryListRow title="Treino A" />);

    const row = getRow('Treino A');
    expect(cellUnder(row, 'Tipo')).toHaveTextContent(/^—$/);
    expect(cellUnder(row, 'Duração')).toHaveTextContent(/^—$/);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['false', false],
  ])('renders "—" when the cell value is %s', (_label, value) => {
    renderList(<LibraryListRow title="Treino A" cells={{ type: value, duration: '8 semanas' }} />);

    const row = getRow('Treino A');
    expect(cellUnder(row, 'Tipo')).toHaveTextContent(/^—$/);
    expect(cellUnder(row, 'Duração')).toHaveTextContent(/^8 semanas$/);
  });

  it('renders every piece of content exactly once in the DOM (no mobile/desktop copies)', () => {
    renderList(
      <LibraryListRow
        title="Treino A"
        subtitle="Força · Superior"
        cells={{ type: 'Hipertrofia', duration: '12 semanas' }}
        onOpen={vi.fn()}
        ariaLabel="Abrir Treino A"
      />,
    );

    expect(screen.getAllByText('Treino A')).toHaveLength(1);
    expect(screen.getAllByText('Força · Superior')).toHaveLength(1);
    expect(screen.getAllByText('Hipertrofia')).toHaveLength(1);
    expect(screen.getAllByText('12 semanas')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Abrir Treino A' })).toHaveLength(1);
  });

  it('keeps one cell per column header for every row shape', () => {
    renderList(
      [
        <LibraryListRow key="full" title="Linha completa" cells={{ type: 'Força', duration: '12 semanas' }} rowMenuProps={{ ariaLabel: 'Ações da linha completa', onDelete: vi.fn() }} selectable selectAriaLabel="Selecionar Linha completa" onOpen={vi.fn()} ariaLabel="Abrir Linha completa" />,
        <LibraryListRow key="bare" title="Linha simples" />,
        <LibraryListRow key="menu" title="Linha com menu" cells={{ type: 'Cardio' }} rowMenuProps={{ ariaLabel: 'Ações da linha com menu', onDelete: vi.fn() }} />,
        <LibraryListRow key="check" title="Linha travada" selectable selectDisabled selectAriaLabel="Linha travada (não pode ser excluída)" />,
      ],
      { selectable: true },
    );

    expect(screen.getAllByRole('columnheader')).toHaveLength(5);
    ['Linha completa', 'Linha simples', 'Linha com menu', 'Linha travada'].forEach((title) => {
      expectCellParity(getRow(title));
    });
  });
});

describe('LibraryListRow open behaviour', () => {
  it('renders the title as a button with ariaLabel that calls onOpen exactly once', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderList(<LibraryListRow title="Treino A" ariaLabel="Abrir Treino A" onOpen={handleOpen} />);

    const nameCell = cellUnder(getRow('Treino A'), 'Rotina');
    await user.click(within(nameCell).getByRole('button', { name: 'Abrir Treino A' }));

    expect(handleOpen).toHaveBeenCalledTimes(1);
  });

  it('calls onOpen once when Enter is pressed on the title button', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderList(<LibraryListRow title="Treino A" ariaLabel="Abrir Treino A" onOpen={handleOpen} />);

    within(getRow('Treino A')).getByRole('button', { name: 'Abrir Treino A' }).focus();
    await user.keyboard('{Enter}');

    expect(handleOpen).toHaveBeenCalledTimes(1);
  });

  it('calls onOpen once when a data cell of the row is clicked', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderList(
      <LibraryListRow title="Treino A" ariaLabel="Abrir Treino A" onOpen={handleOpen} cells={{ duration: '12 semanas' }} />,
    );

    await user.click(cellUnder(getRow('Treino A'), 'Duração'));

    expect(handleOpen).toHaveBeenCalledTimes(1);
  });

  it('calls onOpen once when a "—" cell, the subtitle or the empty actions cell is clicked', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderList(
      <LibraryListRow title="Treino A" subtitle="Legenda da linha" ariaLabel="Abrir Treino A" onOpen={handleOpen} />,
    );
    const row = getRow('Treino A');

    await user.click(cellUnder(row, 'Tipo'));
    expect(handleOpen).toHaveBeenCalledTimes(1);

    await user.click(within(row).getByText('Legenda da linha'));
    expect(handleOpen).toHaveBeenCalledTimes(2);

    await user.click(within(row).getAllByRole('cell')[3]);
    expect(handleOpen).toHaveBeenCalledTimes(3);
  });

  it('opens only the clicked row', async () => {
    const user = userEvent.setup();
    const handleOpenA = vi.fn();
    const handleOpenB = vi.fn();
    renderList([
      <LibraryListRow key="a" title="Treino A" ariaLabel="Abrir Treino A" onOpen={handleOpenA} cells={{ duration: '12 semanas' }} />,
      <LibraryListRow key="b" title="Treino B" ariaLabel="Abrir Treino B" onOpen={handleOpenB} cells={{ duration: '8 semanas' }} />,
    ]);

    await user.click(cellUnder(getRow('Treino B'), 'Duração'));

    expect(handleOpenB).toHaveBeenCalledTimes(1);
    expect(handleOpenA).not.toHaveBeenCalled();
  });

  it('does not call onOpen when the header row is clicked', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    renderList(<LibraryListRow title="Treino A" ariaLabel="Abrir Treino A" onOpen={handleOpen} />);

    await user.click(screen.getByRole('columnheader', { name: 'Duração' }));

    expect(handleOpen).not.toHaveBeenCalled();
  });
});

describe('LibraryListRow actions cell', () => {
  it('renders the RowMenu in the actions cell and opens it without calling onOpen', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    const handleDelete = vi.fn();
    renderList(
      <LibraryListRow
        title="Treino A"
        ariaLabel="Abrir Treino A"
        onOpen={handleOpen}
        rowMenuProps={{ ariaLabel: 'Ações do Treino A', onDelete: handleDelete }}
      />,
    );
    const actionsCell = within(getRow('Treino A')).getAllByRole('cell')[3];

    await user.click(within(actionsCell).getByRole('button', { name: 'Ações do Treino A' }));

    expect(within(actionsCell).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect(handleOpen).not.toHaveBeenCalled();
  });

  it('runs the menu item without calling onOpen', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();
    renderList(
      <LibraryListRow
        title="Treino A"
        ariaLabel="Abrir Treino A"
        onOpen={handleOpen}
        rowMenuProps={{ ariaLabel: 'Ações do Treino A', onEdit: handleEdit, onDelete: handleDelete }}
      />,
    );
    const row = getRow('Treino A');

    await user.click(within(row).getByRole('button', { name: 'Ações do Treino A' }));
    await user.click(within(row).getByRole('button', { name: 'Excluir' }));

    expect(handleDelete).toHaveBeenCalledTimes(1);
    expect(handleEdit).not.toHaveBeenCalled();
    expect(handleOpen).not.toHaveBeenCalled();
  });

  it('renders an empty actions cell when rowMenuProps is not provided', () => {
    renderList(<LibraryListRow title="Treino A" ariaLabel="Abrir Treino A" onOpen={vi.fn()} />);

    const row = getRow('Treino A');
    expect(within(row).getAllByRole('cell')[3]).toBeEmptyDOMElement();
    expect(within(row).queryByRole('button', { name: /ações/i })).not.toBeInTheDocument();
  });
});

describe('LibraryListRow selection cell', () => {
  it('renders the checkbox in the trailing cell; toggling does not call onOpen', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    const handleToggle = vi.fn();
    renderList(
      <LibraryListRow
        title="Treino A"
        ariaLabel="Abrir Treino A"
        onOpen={handleOpen}
        selectable
        selected={false}
        onToggleSelect={handleToggle}
        selectAriaLabel="Selecionar Treino A"
      />,
      { selectable: true },
    );
    const selectionCell = within(getRow('Treino A')).getAllByRole('cell')[4];
    const checkbox = within(selectionCell).getByRole('checkbox', { name: 'Selecionar Treino A' });

    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);

    expect(handleToggle).toHaveBeenCalledTimes(1);
    expect(handleOpen).not.toHaveBeenCalled();
  });

  it('reflects the selected prop on the checkbox', () => {
    renderList(
      <LibraryListRow title="Treino A" selectable selected selectAriaLabel="Selecionar Treino A" onToggleSelect={vi.fn()} />,
      { selectable: true },
    );

    expect(within(getRow('Treino A')).getByRole('checkbox', { name: 'Selecionar Treino A' })).toBeChecked();
  });

  it('keeps an empty selection cell on a non-selectable row of a selectable list', () => {
    renderList(
      [
        <LibraryListRow key="draft" title="Rascunho local" />,
        <LibraryListRow key="item" title="Treino A" selectable selectAriaLabel="Selecionar Treino A" onToggleSelect={vi.fn()} />,
      ],
      { selectable: true },
    );
    const draftRow = getRow('Rascunho local');

    expect(within(draftRow).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(draftRow).getAllByRole('cell')).toHaveLength(5);
    expect(within(draftRow).getAllByRole('cell')[4]).toBeEmptyDOMElement();
    expect(within(getRow('Treino A')).getByRole('checkbox', { name: 'Selecionar Treino A' })).toBeInTheDocument();
  });

  it('renders no selection cell and no checkbox when the list is not selectable', () => {
    renderList(<LibraryListRow title="Treino A" />);

    const row = getRow('Treino A');
    expect(within(row).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(row).getAllByRole('cell')).toHaveLength(4);
  });

  it('keeps the checkbox but disables it when selectDisabled; clicking it neither toggles nor opens', async () => {
    const user = userEvent.setup();
    const handleOpen = vi.fn();
    const handleToggle = vi.fn();
    renderList(
      <LibraryListRow
        title="Geral"
        ariaLabel="Abrir Geral"
        onOpen={handleOpen}
        selectable
        selectDisabled
        onToggleSelect={handleToggle}
        selectAriaLabel="Geral (não pode ser excluída)"
      />,
      { selectable: true },
    );
    const checkbox = within(getRow('Geral')).getByRole('checkbox', { name: /não pode ser excluída/i });

    expect(checkbox).toBeDisabled();
    await user.click(checkbox);

    expect(handleToggle).not.toHaveBeenCalled();
    expect(handleOpen).not.toHaveBeenCalled();
  });
});
