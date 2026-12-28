import { useState } from 'react';
import PropTypes from 'prop-types';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import RulesSection from './RulesSection';

const DEFAULT_CONFIG = {
  minPodiumWeeks: 2,
  closeWeekday: 0,
  closeHour: 21,
  timeZone: 'America/Sao_Paulo',
  minWorkoutMinutes: 10,
  riskLimit: 70,
  riskWeeks: 2,
  batchCount: 5,
  batchMinutes: 30,
};

// Stateful stand-in for the settings page: keeps the draft and exposes every change to the spy
const Harness = ({ initialConfig = DEFAULT_CONFIG, onChange = () => {} }) => {
  const [config, setConfig] = useState(initialConfig);
  const handleChange = (field, value) => {
    onChange(field, value);
    setConfig((current) => ({ ...current, [field]: value }));
  };
  return <RulesSection config={config} onChange={handleChange} />;
};

Harness.propTypes = {
  initialConfig: PropTypes.object,
  onChange: PropTypes.func,
};

// Select of a rule by its accessible name
const selectOf = (name) => screen.getByRole('combobox', { name });

describe('RulesSection', () => {
  it('PAN-41 renders all fairness rules with the values of the configuration', () => {
    render(<Harness />);
    expect(selectOf('Mínimo para o pódio')).toHaveDisplayValue('2 semanas válidas');
    expect(within(screen.getByRole('group', { name: 'Fechamento da semana' })).getAllByRole('combobox')).toHaveLength(1);
    expect(selectOf('Fechamento da semana')).toHaveDisplayValue('Domingo · 21:00');
    expect(selectOf('Tempo mínimo de treino')).toHaveDisplayValue('10 minutos');
    expect(selectOf('Alerta de risco')).toHaveDisplayValue('Abaixo de 70% por 2 semanas');
    expect(selectOf('Registro em lote')).toHaveDisplayValue('5 registros em 30 min');
  });

  it('PAN-41 names the time zone in the support text of the close', () => {
    render(<Harness />);
    expect(screen.getByText('Fuso America/Sao_Paulo. Registros depois ficam no histórico.')).toBeInTheDocument();
  });

  it('PAN-41 offers 1 to 4 weeks for the podium minimum and applies the choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const select = selectOf('Mínimo para o pódio');
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '1 semana válida',
      '2 semanas válidas',
      '3 semanas válidas',
      '4 semanas válidas',
    ]);
    await user.selectOptions(select, '4 semanas válidas');
    expect(select).toHaveDisplayValue('4 semanas válidas');
    expect(onChange).toHaveBeenCalledWith('minPodiumWeeks', 4);
  });

  it('PAN-41 changes the close day and hour', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.selectOptions(selectOf('Fechamento da semana'), 'Segunda · 18:00');
    expect(selectOf('Fechamento da semana')).toHaveDisplayValue('Segunda · 18:00');
    expect(onChange).toHaveBeenCalledWith('closeWeekday', 1);
    expect(onChange).toHaveBeenCalledWith('closeHour', 18);
  });

  it('PAN-41 offers every weekday and hour of the close as one "Dia · HH:00" choice', () => {
    render(<Harness />);
    const options = within(selectOf('Fechamento da semana')).getAllByRole('option').map((option) => option.textContent);
    expect(options).toHaveLength(7 * 24);
    expect(options).toEqual(expect.arrayContaining(['Domingo · 21:00', 'Sábado · 00:00', 'Quarta · 07:00']));
  });

  it('PAN-41 changes the minimum workout time', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.selectOptions(selectOf('Tempo mínimo de treino'), '20 minutos');
    expect(selectOf('Tempo mínimo de treino')).toHaveDisplayValue('20 minutos');
    expect(onChange).toHaveBeenCalledWith('minWorkoutMinutes', 20);
  });

  it('PAN-41 changes the risk alert limit and weeks together from one select', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const options = within(selectOf('Alerta de risco')).getAllByRole('option').map((option) => option.textContent);
    expect(options[0]).toBe('Abaixo de 50% por 1 semana');
    expect(options).toContain('Abaixo de 90% por 4 semanas');
    await user.selectOptions(selectOf('Alerta de risco'), 'Abaixo de 80% por 3 semanas');
    expect(selectOf('Alerta de risco')).toHaveDisplayValue('Abaixo de 80% por 3 semanas');
    expect(onChange).toHaveBeenCalledWith('riskLimit', 80);
    expect(onChange).toHaveBeenCalledWith('riskWeeks', 3);
  });

  it('PAN-41 changes the batch registration count and minutes together from one select', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.selectOptions(selectOf('Registro em lote'), '8 registros em 60 min');
    expect(selectOf('Registro em lote')).toHaveDisplayValue('8 registros em 60 min');
    expect(onChange).toHaveBeenCalledWith('batchCount', 8);
    expect(onChange).toHaveBeenCalledWith('batchMinutes', 60);
  });

  it('PAN-41 still shows a saved value that is not one of the usual steps', () => {
    render(<Harness initialConfig={{ ...DEFAULT_CONFIG, minWorkoutMinutes: 7, riskLimit: 73 }} />);
    expect(selectOf('Tempo mínimo de treino')).toHaveDisplayValue('7 minutos');
    expect(selectOf('Alerta de risco')).toHaveDisplayValue('Abaixo de 73% por 2 semanas');
  });

  it('GAM-27 offers 100% and 85% in Sequência conta semanas a partir de', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initialConfig={{ ...DEFAULT_CONFIG, streakThreshold: 100 }} onChange={onChange} />);

    expect(screen.getAllByRole('group').map((group) => group.querySelector('legend').textContent)).toEqual([
      'Mínimo para o pódio',
      'Fechamento da semana',
      'Tempo mínimo de treino',
      'Alerta de risco',
      'Sequência conta semanas a partir de',
      'Registro em lote',
    ]);
    const select = selectOf('Sequência conta semanas a partir de');
    expect(select.tagName).toBe('SELECT');
    expect(select).toHaveClass('input');
    expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(['100% (padrão)', '85%']);
    expect(select).toHaveDisplayValue('100% (padrão)');
    expect(screen.getByText('Opção 85%: mais tolerante, em teste no beta.')).toBeInTheDocument();

    await user.selectOptions(select, '85%');

    expect(onChange).toHaveBeenCalledWith('streakThreshold', 85);
    expect(select).toHaveDisplayValue('85%');
  });

  it('GAM-27 shows 100% when the configuration has no streak threshold yet', () => {
    render(<Harness />);
    expect(selectOf('Sequência conta semanas a partir de')).toHaveDisplayValue('100% (padrão)');
  });
});
