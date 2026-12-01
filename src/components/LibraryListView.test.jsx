import userEvent from '@testing-library/user-event';
import { Inbox } from 'lucide-react';
import { render, screen, within } from '../test/test-utils';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../test/libraryTable';
import LibraryListView from './LibraryListView';
import { LibraryListRow } from './LibraryList';

const empty = {
  icon: Inbox,
  title: 'Sem itens ainda',
  description: 'Crie o primeiro item.',
  actionLabel: 'Criar primeiro item',
  onAction: vi.fn(),
};

const baseProps = {
  status: 'ready',
  errorTitle: 'Não foi possível carregar os itens',
  onRetry: vi.fn(),
  empty,
  toolbar: <div>toolbar</div>,
  noResultsMessage: 'Nada por aqui.',
  nameLabel: 'Item',
};

const COLUMNS = [
  { key: 'kind', label: 'Tipo' },
  { key: 'size', label: 'Tamanho' },
];

describe('LibraryListView', () => {
  it('shows the loading screen during the initial load', () => {
    render(<LibraryListView {...baseProps} status="loading" />);
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(screen.queryByText('toolbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows an alert with retry on load error', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<LibraryListView {...baseProps} status="error" loadError="Falhou" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows the empty block with its CTA and no toolbar when the library is empty', async () => {
    const user = userEvent.setup();
    render(<LibraryListView {...baseProps} isEmptyLibrary />);

    expect(screen.getByRole('heading', { name: 'Sem itens ainda' })).toBeInTheDocument();
    expect(screen.queryByText('toolbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Criar primeiro item' }));
    expect(empty.onAction).toHaveBeenCalled();
  });

  it('falls through to the list when empty is omitted, even if isEmptyLibrary is set', () => {
    const propsWithoutEmpty = { ...baseProps, empty: undefined };
    render(
      <LibraryListView {...propsWithoutEmpty} isEmptyLibrary>
        <LibraryListRow title="Item um" />
      </LibraryListView>,
    );
    expect(screen.getByText('toolbar')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByRole('row', { name: /Item um/ })).toBeInTheDocument();
  });

  it('renders toolbar, batch bar, rows and footer when ready', () => {
    render(
      <LibraryListView
        {...baseProps}
        batch={{ allSelected: false, selectedCount: 0, onToggleSelectAll: vi.fn(), onDelete: vi.fn() }}
        footer={{ shown: 1, total: 1, noun: 'item', nounPlural: 'itens', onShowMore: vi.fn() }}
      >
        <LibraryListRow title="Item um" />
      </LibraryListView>,
    );
    expect(screen.getByText('toolbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Selecionar todos' })).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByRole('row', { name: /Item um/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 1 de 1 item');
  });

  it('shows the no-results block when there are no rows', () => {
    render(<LibraryListView {...baseProps} isNoResults />);
    expect(screen.getByRole('heading', { name: 'Sem resultados' })).toBeInTheDocument();
    expect(screen.getByText('Nada por aqui.')).toBeInTheDocument();
    expect(screen.getByText('toolbar')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the no-results block instead of an empty table when columns are given', () => {
    render(<LibraryListView {...baseProps} columns={COLUMNS} selectable isNoResults>{[]}</LibraryListView>);
    expect(screen.getByRole('heading', { name: 'Sem resultados' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader')).not.toBeInTheDocument();
  });

  it('hides the footer while the server total is 0 (e.g. only a local draft row)', () => {
    render(
      <LibraryListView
        {...baseProps}
        footer={{ shown: 0, total: 0, noun: 'item', nounPlural: 'itens', onShowMore: vi.fn() }}
      >
        <LibraryListRow title="Rascunho" />
      </LibraryListView>,
    );
    expect(screen.getByText('Rascunho')).toBeInTheDocument();
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument();
  });

  it('hides the batch bar when batch is null (no selectable rows)', () => {
    render(
      <LibraryListView {...baseProps} batch={null}>
        <LibraryListRow title="Rascunho" />
      </LibraryListView>,
    );
    expect(screen.queryByRole('button', { name: 'Selecionar todos' })).not.toBeInTheDocument();
  });

  it('renders the rows in a design-system table inside a table card', () => {
    render(
      <LibraryListView {...baseProps}>
        <LibraryListRow title="Item um" />
      </LibraryListView>,
    );
    const table = screen.getByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expect(table.closest('.table-card')).not.toBeNull();
  });

  it('forwards nameLabel to the list and defaults to no data columns and no selection column', () => {
    render(
      <LibraryListView {...baseProps} nameLabel="Técnica">
        <LibraryListRow title="Item um" />
      </LibraryListView>,
    );
    expectColumnHeaders(['Técnica', 'Ações']);
    expectCellParity(screen.getByRole('row', { name: /Item um/ }));
  });

  it('forwards columns to the list so rows resolve their cells by column key', () => {
    render(
      <LibraryListView {...baseProps} columns={COLUMNS}>
        <LibraryListRow title="Item um" cells={{ size: '3 treinos' }} />
      </LibraryListView>,
    );
    expectColumnHeaders(['Item', 'Tipo', 'Tamanho', 'Ações']);
    const row = screen.getByRole('row', { name: /Item um/ });
    expect(cellUnder(row, 'Tipo')).toHaveTextContent(/^—$/);
    expect(cellUnder(row, 'Tamanho')).toHaveTextContent(/^3 treinos$/);
    expect(screen.getAllByText('3 treinos')).toHaveLength(1);
    expectCellParity(row);
  });

  it('forwards selectable to the list: trailing selection header and a selection cell on every row', () => {
    render(
      <LibraryListView {...baseProps} columns={COLUMNS} selectable>
        <LibraryListRow title="Rascunho" />
        <LibraryListRow title="Item um" selectable selectAriaLabel="Selecionar Item um" onToggleSelect={vi.fn()} />
      </LibraryListView>,
    );
    expectColumnHeaders(['Item', 'Tipo', 'Tamanho', 'Ações', 'Selecionar']);
    const draftRow = screen.getByRole('row', { name: /Rascunho/ });
    expectCellParity(draftRow);
    expect(within(draftRow).queryByRole('checkbox')).not.toBeInTheDocument();
    const itemRow = screen.getByRole('row', { name: /Item um/ });
    expectCellParity(itemRow);
    expect(within(itemRow).getByRole('checkbox', { name: 'Selecionar Item um' })).toBeInTheDocument();
  });

  it('opens a row from a cell click but not from its checkbox', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onToggleSelect = vi.fn();
    render(
      <LibraryListView {...baseProps} columns={COLUMNS} selectable>
        <LibraryListRow
          title="Item um"
          ariaLabel="Abrir Item um"
          onOpen={onOpen}
          cells={{ size: '3 treinos' }}
          selectable
          selectAriaLabel="Selecionar Item um"
          onToggleSelect={onToggleSelect}
        />
      </LibraryListView>,
    );
    const row = screen.getByRole('row', { name: /Item um/ });

    await user.click(within(row).getByRole('checkbox', { name: 'Selecionar Item um' }));
    expect(onToggleSelect).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();

    await user.click(cellUnder(row, 'Tamanho'));
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
