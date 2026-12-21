import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import PropTypes from 'prop-types';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../test/test-utils';
import PrescriptionField from './PrescriptionField';

// Stateful host of the field, starting from `initial` over an empty reps prescription.
const Harness = ({ initial, exerciseType }) => {
  const [formData, setFormData] = useState({ prescriptionMode: 'reps', sets: '', repetitionsMin: '', repetitionsMax: '', duration: '', ...initial });
  return (
    <PrescriptionField
      idPrefix="input-mode"
      formData={formData}
      exerciseType={exerciseType}
      onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
    />
  );
};

Harness.propTypes = { initial: PropTypes.object, exerciseType: PropTypes.string };
Harness.defaultProps = { initial: {}, exerciseType: '' };

describe('PrescriptionField — mobile keyboard (inputMode)', () => {
  it('opens a numeric keypad for sets and both rep fields', () => {
    render(<Harness />);

    expect(screen.getByLabelText('Séries')).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByLabelText('Repetições mínimas')).toHaveAttribute('inputmode', 'numeric');
    expect(screen.getByLabelText('Repetições máximas')).toHaveAttribute('inputmode', 'numeric');
  });

  it('opens a decimal keypad for the duration in minutes (cardio default)', () => {
    render(<Harness initial={{ prescriptionMode: 'duration' }} exerciseType="cardio" />);

    expect(screen.getByRole('radio', { name: 'min' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Duração')).toHaveAttribute('inputmode', 'decimal');
  });

  it('opens a numeric keypad for the duration in seconds', () => {
    render(<Harness initial={{ prescriptionMode: 'duration' }} exerciseType="strength" />);

    expect(screen.getByRole('radio', { name: 'seg' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByLabelText('Duração')).toHaveAttribute('inputmode', 'numeric');
  });

  it('switches the duration keypad when the trainer changes the unit', async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ prescriptionMode: 'duration' }} exerciseType="strength" />);

    await user.click(screen.getByRole('radio', { name: 'min' }));
    expect(screen.getByLabelText('Duração')).toHaveAttribute('inputmode', 'decimal');

    await user.click(screen.getByRole('radio', { name: 'seg' }));
    expect(screen.getByLabelText('Duração')).toHaveAttribute('inputmode', 'numeric');
  });
});
