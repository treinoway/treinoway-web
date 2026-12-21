import { useState } from 'react';
import PropTypes from 'prop-types';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '../../../test/test-utils';
import api from '../../../api/axios';
import { useToast } from '../../../contexts/ToastContext';
import useSectionReorder from '../../../hooks/useSectionReorder';
import { sortSections } from '../../../utils/anamnesisEditor';
import AnamnesisOutlinePanel from '../AnamnesisOutlinePanel';

vi.mock('../../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const REORDER_URL = '/trainer/anamneses/a1/sections/reorder';
const TITLES = /^(Saúde|Treino|Nutrição)$/;

const SECTIONS = [
  { id: 's1', title: 'Saúde', description: '', order: 0, questions: [] },
  { id: 's2', title: 'Treino', description: '', order: 1, questions: [] },
  { id: 's3', title: 'Nutrição', description: '', order: 2, questions: [] },
];

const SECTIONS_EDITOR = {
  showSectionForm: false,
  sectionForm: { title: '' },
  savingSection: false,
  openSectionForm: vi.fn(),
  closeSectionForm: vi.fn(),
  changeSectionTitle: vi.fn(),
  handleAddSection: vi.fn(),
  handleDeleteSection: vi.fn(),
  handleEditSection: vi.fn(),
};

const SELECTION = {
  selectedSectionId: null,
  selectedQuestionId: null,
  handleSelectSection: vi.fn(),
  handleSelectQuestion: vi.fn(),
};

// Outline panel wired to the real reorder hook, the way AnamnesisEditorWorkspace wires it.
const OutlineWithReorder = ({ isGeneral, refetch }) => {
  const [anamnesis, setAnamnesis] = useState({ id: 'a1', isGeneral, sections: SECTIONS });
  const reorder = useSectionReorder({ anamnesisId: anamnesis.id, anamnesis, setAnamnesis, refetch });
  return (
    <AnamnesisOutlinePanel
      sections={sortSections(anamnesis.sections)}
      isGeneral={isGeneral}
      selection={SELECTION}
      sectionsEditor={SECTIONS_EDITOR}
      reorder={reorder}
      onDeleteQuestion={vi.fn()}
    />
  );
};

OutlineWithReorder.propTypes = { isGeneral: PropTypes.bool.isRequired, refetch: PropTypes.func.isRequired };

// Renders the outline of a regular (or general) anamnesis with three sections.
const renderOutline = ({ isGeneral = false } = {}) => {
  const refetch = vi.fn();
  render(<OutlineWithReorder isGeneral={isGeneral} refetch={refetch} />);
  return { refetch };
};

// Section titles in the order the outline shows them.
const sectionOrder = () => screen.getAllByText(TITLES).map((node) => node.textContent);

// The up or down move button of a section.
const moveButton = (title, direction) => screen.getByRole('button', { name: `Mover seção ${title} para ${direction}` });

let showToast;

beforeEach(() => {
  vi.clearAllMocks();
  showToast = vi.fn();
  useToast.mockReturnValue({ showToast });
  api.patch.mockResolvedValue({ data: {} });
});

describe('Anamnesis outline — section up/down buttons', () => {
  it('every section has up and down icon buttons named after it', () => {
    renderOutline();

    SECTIONS.forEach(({ title }) => {
      expect(moveButton(title, 'cima')).toHaveClass('icon-button');
      expect(moveButton(title, 'baixo')).toHaveClass('icon-button');
    });
  });

  it('the first section cannot go up and the last cannot go down', () => {
    renderOutline();

    expect(moveButton('Saúde', 'cima')).toBeDisabled();
    expect(moveButton('Saúde', 'baixo')).toBeEnabled();
    expect(moveButton('Treino', 'cima')).toBeEnabled();
    expect(moveButton('Treino', 'baixo')).toBeEnabled();
    expect(moveButton('Nutrição', 'cima')).toBeEnabled();
    expect(moveButton('Nutrição', 'baixo')).toBeDisabled();
  });

  it('"para baixo" moves the section one position down and saves the order', async () => {
    const user = userEvent.setup();
    renderOutline();

    await user.click(moveButton('Saúde', 'baixo'));

    await waitFor(() => expect(sectionOrder()).toEqual(['Treino', 'Saúde', 'Nutrição']));
    expect(api.patch).toHaveBeenCalledWith(REORDER_URL, { orderedIds: ['s2', 's1', 's3'] });
  });

  it('"para cima" moves the section one position up and saves the order', async () => {
    const user = userEvent.setup();
    renderOutline();

    await user.click(moveButton('Nutrição', 'cima'));

    await waitFor(() => expect(sectionOrder()).toEqual(['Saúde', 'Nutrição', 'Treino']));
    expect(api.patch).toHaveBeenCalledWith(REORDER_URL, { orderedIds: ['s1', 's3', 's2'] });
  });

  it('moving does not select the section', async () => {
    const user = userEvent.setup();
    renderOutline();

    await user.click(moveButton('Treino', 'baixo'));

    expect(SELECTION.handleSelectSection).not.toHaveBeenCalled();
  });

  it('a failed save shows the error and reloads the anamnesis', async () => {
    const user = userEvent.setup();
    api.patch.mockRejectedValue({ userMessage: 'Não foi possível reordenar' });
    const { refetch } = renderOutline();

    await user.click(moveButton('Saúde', 'baixo'));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível reordenar', 'error'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('the general anamnesis has no move buttons (its sections are fixed)', () => {
    renderOutline({ isGeneral: true });

    expect(screen.queryByRole('button', { name: /^Mover seção/ })).not.toBeInTheDocument();
  });
});
