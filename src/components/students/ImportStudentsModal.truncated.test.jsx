import { render, screen } from '../../test/test-utils';
import ImportStudentsModal from './ImportStudentsModal';

const students = [
  { fullName: 'Ana Souza', email: 'ana@example.com', plan: 'Mensal', status: 'Entregue', duplicateEmail: false, existing: null },
];

// Renders the preview step with the given summary.
const renderPreview = (summary) =>
  render(
    <ImportStudentsModal
      onClose={vi.fn()}
      importStep="preview"
      onSelectPlatform={vi.fn()}
      onGoBack={vi.fn()}
      importFile={null}
      onFileChange={vi.fn()}
      importLoading={false}
      onSubmitPreview={vi.fn()}
      importData={{ students, summary }}
      selectedEmails={new Set()}
      onToggleStudent={vi.fn()}
      onToggleAll={vi.fn()}
      onImport={vi.fn()}
    />,
  );

describe('ImportStudentsModal — truncated sheet', () => {
  it('warns with a design-system Banner that only the first 2000 rows were read', () => {
    renderPreview({ total: 2000, withEmail: 2000, withoutEmail: 0, duplicateEmails: 0, truncated: true });

    const banner = screen.getByRole('note');
    expect(banner).toHaveClass('ds-banner', 'ds-banner--inline', 'ds-banner--warning');
    expect(banner).toHaveTextContent(/apenas as primeiras 2000 linhas/i);
  });

  it('shows no warning when the sheet was read in full', () => {
    renderPreview({ total: 1, withEmail: 1, withoutEmail: 0, duplicateEmails: 0 });

    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
