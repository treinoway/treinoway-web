import { render, screen, within } from '../../test/test-utils';
import ImportStudentsModal from './ImportStudentsModal';

const EXPORT_HINT = /exporte a lista de alunos em formato xlsx/i;

const previewData = {
  students: [
    { fullName: 'Ana Souza', email: 'ana@example.com', plan: 'Mensal', status: 'Entregue', duplicateEmail: false, existing: null },
    { fullName: 'Bruno Lima', email: 'bruno@example.com', plan: 'Mensal', status: 'Entregue', duplicateEmail: false, existing: null },
  ],
  summary: { total: 2, withEmail: 2, withoutEmail: 0, duplicateEmails: 0 },
};

// Renders the modal on the given step with no-op handlers.
const renderModal = (overrides = {}) =>
  render(
    <ImportStudentsModal
      onClose={vi.fn()}
      importStep="upload"
      onSelectPlatform={vi.fn()}
      onGoBack={vi.fn()}
      importFile={null}
      onFileChange={vi.fn()}
      importLoading={false}
      onSubmitPreview={vi.fn()}
      importData={null}
      selectedEmails={new Set()}
      onToggleStudent={vi.fn()}
      onToggleAll={vi.fn()}
      onImport={vi.fn()}
      onSendInvites={vi.fn()}
      {...overrides}
    />,
  );

describe('ImportStudentsModal', () => {
  it('C15 renders inside the design-system Modal', () => {
    renderModal();

    const dialog = screen.getByRole('dialog', { name: /importar do primecoaching/i });
    expect(dialog).toHaveClass('ds-modal');
  });

  it('C15 shows the export instruction with the design-system Banner (info note)', () => {
    renderModal();

    const banner = screen.getByRole('note');
    expect(banner).toHaveClass('ds-banner', 'ds-banner--inline');
    expect(within(banner).getByText(EXPORT_HINT).tagName).toBe('P');
    expect(within(banner).getByText(EXPORT_HINT)).toHaveClass('ds-banner__text');
  });

  it('C11 the preview footer primary button reads "Importar N alunos" for the selection', () => {
    renderModal({
      importStep: 'preview',
      importData: previewData,
      selectedEmails: new Set(['ana@example.com', 'bruno@example.com']),
    });

    const button = screen.getByRole('button', { name: /^importar 2 alunos$/i });
    expect(button).toHaveClass('btn--primary');
    expect(button).toBeEnabled();
    expect(screen.queryByRole('button', { name: /convite/i })).not.toBeInTheDocument();
  });

  it('C11 the preview footer button uses the singular for one student', () => {
    renderModal({
      importStep: 'preview',
      importData: previewData,
      selectedEmails: new Set(['ana@example.com']),
    });

    expect(screen.getByRole('button', { name: /^importar 1 aluno$/i })).toHaveClass('btn--primary');
  });

  it('C11 the preview footer button is disabled with nothing selected', () => {
    renderModal({ importStep: 'preview', importData: previewData, selectedEmails: new Set() });

    const button = screen.getByRole('button', { name: /^importar 0 alunos$/i });
    expect(button).toHaveClass('btn--primary');
    expect(button).toBeDisabled();
  });
});
