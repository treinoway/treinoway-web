import userEvent from '@testing-library/user-event';
import { render, screen } from '../test/test-utils';
import StudentCockpitHero from './StudentCockpitHero';

const WHATSAPP_URL = /^https:\/\/wa\.me\/5511999998888(\?text=)?$/;
const FOREIGN_WHATSAPP_URL = /^https:\/\/wa\.me\/351912345678(\?text=)?$/;

const student = { firstName: 'Lucas', lastName: 'Ferreira', email: 'lucas@email.com' };

// The "Abrir no WhatsApp" control, whether rendered as a button or a link.
const getWhatsappControl = () => screen.getByText('Abrir no WhatsApp', { selector: 'button, a' });

// Asserts the control opens the given wa.me URL in a new tab (anchor target or window.open).
const expectOpensInNewTab = async (control, urlPattern) => {
  if (control.tagName === 'A') {
    expect(control.getAttribute('href')).toMatch(urlPattern);
    expect(control).toHaveAttribute('target', '_blank');
    expect(control.getAttribute('rel')).toMatch(/noopener/);
    return;
  }
  const user = userEvent.setup();
  await user.click(control);
  expect(window.open).toHaveBeenCalledTimes(1);
  const [url, target] = window.open.mock.calls[0];
  expect(url).toMatch(urlPattern);
  expect(target).toBe('_blank');
};

describe('StudentCockpitHero — student phone (criterion 12)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a Brazilian phone formatted', () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+5511999998888' }} />);

    expect(screen.getByText('(11) 99999-8888')).toBeInTheDocument();
    expect(screen.queryByText('Sem telefone')).not.toBeInTheDocument();
  });

  it('shows a foreign phone with its country code', () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+351912345678' }} />);

    expect(screen.getByText('+351 912345678')).toBeInTheDocument();
  });

  it('offers "Abrir no WhatsApp" as a DS secondary button', () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+5511999998888' }} />);

    expect(getWhatsappControl()).toHaveClass('btn--secondary');
  });

  it('opens the student conversation on wa.me in a new tab', async () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+5511999998888' }} />);

    await expectOpensInNewTab(getWhatsappControl(), WHATSAPP_URL);
  });

  it('opens a foreign number on wa.me with its country code', async () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+351912345678' }} />);

    await expectOpensInNewTab(getWhatsappControl(), FOREIGN_WHATSAPP_URL);
  });

  it.each([
    ['null', null],
    ['missing', undefined],
  ])('says "Sem telefone" and offers no WhatsApp action when the phone is %s', (_label, phone) => {
    render(<StudentCockpitHero student={{ ...student, phone }} />);

    expect(screen.getByText('Sem telefone')).toBeInTheDocument();
    expect(screen.queryByText('Abrir no WhatsApp')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /whatsapp/i })).not.toBeInTheDocument();
  });

  it('keeps the name and email alongside the phone', () => {
    render(<StudentCockpitHero student={{ ...student, phone: '+5511999998888' }} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Lucas Ferreira' })).toBeInTheDocument();
    expect(screen.getByText('lucas@email.com')).toBeInTheDocument();
  });
});
