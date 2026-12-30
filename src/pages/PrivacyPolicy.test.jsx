import { screen, renderWithRouter } from '../test/test-utils';
import PrivacyPolicy from './PrivacyPolicy';

// Returns the container text with every run of whitespace collapsed to one space.
const normalizedText = (container) => container.textContent.replace(/\s+/g, ' ');

describe('PrivacyPolicy', () => {
  it('renders the page heading', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('heading', { name: /privacidade e proteção de dados/i })
    ).toBeInTheDocument();
  });

  it('renders the brand lockup image with an accessible name', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(screen.getAllByRole('img', { name: /teufit/i }).length).toBeGreaterThan(0);
  });

  it('renders a back-to-login link in the header', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('link', { name: /entrar na plataforma/i })
    ).toHaveAttribute('href', '/login');
  });

  it('renders the footer link back to login', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('link', { name: /voltar para o login/i })
    ).toHaveAttribute('href', '/login');
  });

  it('renders the footer link to the terms of use', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('link', { name: /termos e condições/i })
    ).toHaveAttribute('href', '/terms');
  });

  it('renders the LGPD contact email in both section 9 (data-subject request) and section 13 (DPO), each with a working mailto href', () => {
    renderWithRouter(<PrivacyPolicy />);

    const links = screen.getAllByRole('link', { name: /contato@teufit\.com\.br/i });
    expect(links.length).toBe(2);
    links.forEach((link) => {
      expect(link).toHaveAttribute('href', 'mailto:contato@teufit.com.br');
    });
  });

  it('lists every profile field the app collects in section 2.1', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);

    expect(screen.getByText(/^Gênero;$/)).toBeInTheDocument();
    expect(screen.getByText(/Endereço completo \(logradouro/i)).toBeInTheDocument();
    expect(screen.getByText(/Foto de avatar do perfil/i)).toBeInTheDocument();
    expect(container.textContent).toMatch(
      /Instagram, WhatsApp, X,\s*Facebook, Threads, LinkedIn e YouTube/
    );
    expect(container.textContent).toMatch(/número de telefone/i);
  });

  it('discloses Firebase Analytics and Crashlytics under legitimate interest', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('heading', { name: /11\. cookies, analytics e tecnologias de rastreamento/i })
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/Firebase Analytics/);
    expect(container.textContent).toMatch(/Firebase Crashlytics/);
    expect(container.textContent).toMatch(/identificador interno de usuário/i);
    expect(container.textContent).toMatch(/base legal desses tratamentos é o\s*legítimo interesse/i);
    expect(container.textContent).not.toMatch(/sujeito ao consentimento do usuário/i);
  });

  it('discloses the Google measurement tools of the web version in section 11.3', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('heading', { name: /11\.3 medição de visitas e de campanhas/i })
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/Google Tag Manager/);
    expect(container.textContent).toMatch(/Google Analytics/);
    expect(container.textContent).toMatch(/Google Ads/);
    expect(container.textContent).not.toMatch(/Não utilizamos cookies ou identificadores de rastreamento publicitário/);
  });

  it('discloses that subscription and billing records survive account deletion', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByText(/registros de assinatura e de cobrança/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/de forma desvinculada dos demais dados pessoais/i)
    ).toBeInTheDocument();
  });

  it('sets the minimum age at 18 for trainers and 13 for students, with no parental-consent promise', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByText(/O cadastro na plataforma TeuFit exige idade mínima de/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Não é permitido o cadastro de crianças menores de 13 anos\./i)
    ).toBeInTheDocument();
    expect(container.textContent).toMatch(/art\. 14,\s*caput\s*, da LGPD/);
    expect(container.textContent).not.toMatch(/beta/i);
    expect(container.textContent).not.toMatch(/convite/i);
  });

  it('renders the LGPD sections', () => {
    renderWithRouter(<PrivacyPolicy />);

    expect(
      screen.getByRole('heading', { name: /1\. introdução — quem somos/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /13\. contato e encarregado/i })
    ).toBeInTheDocument();
  });

  it('shows the updated revision date in the hero and the footer', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);

    expect(screen.getAllByText(/última atualização: 30 de dezembro de 2026/i)).toHaveLength(2);
    expect(normalizedText(container)).not.toContain('28 de dezembro de 2026');
  });

  it('lists the subscription and payment data in section 2.6', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Plano contratado, ciclo, datas, valores e status de pagamento. O cartão é informado diretamente à Stripe. A TeuFit só tem acesso à bandeira, aos quatro últimos dígitos e à validade.'
    );
    expect(
      screen.getByRole('heading', {
        name: '2.6 Dados de assinatura e pagamento (personal trainer)',
      })
    ).toBeInTheDocument();
  });

  it('states the billing purpose and its legal basis', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Cobrança da Assinatura da Plataforma: processar pagamentos, renovações, reembolsos e contestações do personal trainer, com base na execução de contrato;'
    );
  });

  it('discloses the data shared with Stripe and that student data is not sent', () => {
    const { container } = renderWithRouter(<PrivacyPolicy />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Com a Stripe, nossa processadora de pagamentos: quando o personal trainer contrata um plano, enviamos nome, e-mail e um identificador interno da conta.'
    );
    expect(text).toContain(
      'A Stripe coleta os dados do cartão e os trata também segundo a sua própria política de privacidade, o que pode incluir o tratamento em outros países.'
    );
    expect(text).toContain(
      'Dados de alunos não são enviados à Stripe;'
    );
    const link = screen.getByRole('link', { name: 'política de privacidade' });
    expect(link).toHaveAttribute('href', 'https://stripe.com/privacy');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
