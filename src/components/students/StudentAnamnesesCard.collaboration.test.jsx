import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '../../test/test-utils';
import StudentAnamnesesCard from './StudentAnamnesesCard';
import { buildAnamnesisLink } from '../../test/anamnesisLinkFixtures';

const LINK = buildAnamnesisLink({ id: 'a1', title: 'Avaliação postural', response: null, canFill: true });

// Renders the card with `anamneses`, with or without `onLink`.
const renderCard = ({ anamneses = [LINK], onLink } = {}) => render(
  <StudentAnamnesesCard anamneses={anamneses} loading={false} onViewAll={vi.fn()} onLink={onLink} onFill={vi.fn()} onViewResponses={vi.fn()} />,
);

describe('StudentAnamnesesCard without onLink (view-only collaborator)', () => {
  it('offers no "Vincular anamnese" in the header, keeping the linked anamneses', () => {
    renderCard();

    expect(screen.queryByRole('button', { name: 'Vincular anamnese' })).not.toBeInTheDocument();
    expect(screen.getByText('Avaliação postural')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver todas as 1 anamneses' })).toBeInTheDocument();
  });

  it('shows the empty state without "Vincular anamnese"', () => {
    renderCard({ anamneses: [] });

    expect(screen.getByText('Sem anamneses vinculadas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vincular anamnese' })).not.toBeInTheDocument();
  });

  it('keeps "Vincular anamnese" when onLink is given', () => {
    renderCard({ onLink: vi.fn() });

    expect(screen.getByRole('button', { name: 'Vincular anamnese' })).toBeInTheDocument();
  });
});
