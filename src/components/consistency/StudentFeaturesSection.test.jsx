import { useState } from 'react';
import PropTypes from 'prop-types';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import StudentFeaturesSection from './StudentFeaturesSection';

const FEATURES = { jokerEnabled: true, badgesEnabled: true, remindersEnabled: true };

// Stateful stand-in for the settings page: keeps the draft and exposes every change to the spy
const Harness = ({ initialConfig = FEATURES, onChange = () => {} }) => {
  const [config, setConfig] = useState(initialConfig);
  const handleChange = (field, value) => {
    onChange(field, value);
    setConfig((current) => ({ ...current, [field]: value }));
  };
  return <StudentFeaturesSection config={config} onChange={handleChange} />;
};

Harness.propTypes = {
  initialConfig: PropTypes.object,
  onChange: PropTypes.func,
};

describe('StudentFeaturesSection', () => {
  it('GAM-27 shows the three switches without the Fase 2 items', () => {
    render(<Harness />);

    const switches = screen.getAllByRole('switch');
    expect(switches.map((item) => item.getAttribute('aria-label'))).toEqual(['Coringa automático', 'Selos e card para stories', 'Lembretes para o aluno']);
    switches.forEach((item) => {
      expect(item).toHaveClass('toggle');
      expect(item).toHaveAttribute('aria-checked', 'true');
    });
    expect(screen.getByText('Tudo sai do mesmo score. Não existe XP, moeda nem rebaixamento.')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Coringa automático' })).toHaveAccessibleDescription('1 a cada 4 semanas válidas, com qualquer personal, guardando no máximo 1. Se a semana fecha abaixo do limite, a sequência do aluno não quebra. Não mexe na média.');
    expect(screen.getByRole('switch', { name: 'Selos e card para stories' })).toHaveAccessibleDescription('Campeonato 100%, pódio, sequência de 4, 12 e 24 semanas, marcos acumulados e maior evolução.');
    expect(screen.getByRole('switch', { name: 'Lembretes para o aluno' })).toHaveAccessibleDescription('No máximo 2 por semana: 3h antes do fechamento, se ainda dá pra fechar, e segunda 9h com o resultado.');
    ['Reações entre alunos', 'Meta do time', 'Grupos do ranking', 'Comprovação por foto', 'Fase 2'].forEach((text) => {
      expect(screen.queryByText(text)).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/temporada/i)).not.toBeInTheDocument();
  });

  it('GAM-27 turns each feature off and on through its switch', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initialConfig={{ jokerEnabled: true, badgesEnabled: false, remindersEnabled: true }} onChange={onChange} />);

    expect(screen.getByRole('switch', { name: 'Selos e card para stories' })).toHaveAttribute('aria-checked', 'false');

    await user.click(screen.getByRole('switch', { name: 'Coringa automático' }));
    await user.click(screen.getByRole('switch', { name: 'Selos e card para stories' }));
    await user.click(screen.getByRole('switch', { name: 'Lembretes para o aluno' }));

    expect(onChange.mock.calls).toEqual([['jokerEnabled', false], ['badgesEnabled', true], ['remindersEnabled', false]]);
    expect(screen.getByRole('switch', { name: 'Coringa automático' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: 'Selos e card para stories' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Lembretes para o aluno' })).toHaveAttribute('aria-checked', 'false');
  });

  it('GAM-27 shows a feature on when the configuration does not have it yet', () => {
    render(<Harness initialConfig={{}} />);

    screen.getAllByRole('switch').forEach((item) => expect(item).toHaveAttribute('aria-checked', 'true'));
  });
});
