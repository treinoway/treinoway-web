import { screen, renderWithRouter } from '../test/test-utils';
import Terms from './Terms';

// Returns the container text with every run of whitespace collapsed to one space.
const normalizedText = (container) => container.textContent.replace(/\s+/g, ' ');

describe('Terms', () => {
  it('opens with the title, with no eyebrow repeating it', () => {
    renderWithRouter(<Terms />);

    const title = screen.getByRole('heading', { level: 1, name: 'Termos e Condições de Uso da TeuFit' });
    expect(title.previousElementSibling).toBeNull();
  });

  it('renders the page heading', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('heading', { name: /termos e condições de uso da teufit/i })
    ).toBeInTheDocument();
  });

  it('renders the brand lockup image with an accessible name', () => {
    renderWithRouter(<Terms />);

    expect(screen.getAllByRole('img', { name: /teufit/i }).length).toBeGreaterThan(0);
  });

  it('renders the three risk-bearing clauses by their section headings', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('heading', { name: /4\. o que a teufit é e o que não é/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /7\. saúde, risco físico e isenção de responsabilidade/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /8\. recursos de inteligência artificial/i })
    ).toBeInTheDocument();
  });

  it('renders the full legal entity with formatted CNPJ', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getAllByText(/adeildo pereira dos santos neto ltda/i).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/62\.464\.274\/0001-99/).length).toBeGreaterThan(0);
  });

  it('renders the contact email with a working mailto href', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('link', { name: /contato@teufit\.com\.br/i })
    ).toHaveAttribute('href', 'mailto:contato@teufit.com.br');
  });

  it('renders links to the privacy policy', () => {
    renderWithRouter(<Terms />);

    const links = screen.getAllByRole('link', { name: /política de privacidade/i });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link).toHaveAttribute('href', '/privacy-policy');
    });
  });

  it('does not present the platform as a beta or invite-gated product', () => {
    const { container } = renderWithRouter(<Terms />);

    expect(container.textContent).not.toMatch(/beta/i);
    expect(container.textContent).not.toMatch(/convite/i);
  });

  it('renders the availability section without beta framing', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('heading', { name: /14\. disponibilidade e alterações do serviço/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/não é garantida de forma contínua, ininterrupta ou livre de erros/i)
    ).toBeInTheDocument();
  });

  it('states the 18+ trainer / 13+ student age split without promising parental consent', () => {
    const { container } = renderWithRouter(<Terms />);

    expect(screen.getByText(/Para criar uma conta na condição de/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Não é permitido o cadastro de crianças menores de 13 anos/i)
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/consentimento específico e em destaque/i);
  });

  it('describes registration as open', () => {
    renderWithRouter(<Terms />);

    expect(screen.getByText(/O cadastro na Plataforma é/i)).toBeInTheDocument();
    expect(screen.getByText('aberto')).toBeInTheDocument();
  });

  it('renders a back-to-login link in the header', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('link', { name: /entrar na plataforma/i })
    ).toHaveAttribute('href', '/login');
  });

  it('renders the footer link back to login', () => {
    renderWithRouter(<Terms />);

    expect(
      screen.getByRole('link', { name: /voltar para o login/i })
    ).toHaveAttribute('href', '/login');
  });

  it('shows the updated revision date in the hero and the footer', () => {
    const { container } = renderWithRouter(<Terms />);

    expect(screen.getAllByText(/última atualização: 30 de dezembro de 2026/i)).toHaveLength(2);
    expect(normalizedText(container)).not.toContain('17 de dezembro de 2026');
  });

  it('gives 14 days to settle a failed renewal before moving the account to the free plan', () => {
    const { container } = renderWithRouter(<Terms />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Se a cobrança da renovação falhar, novas tentativas serão feitas por até 14 (quatorze) dias, e o plano continua ativo nesse prazo.'
    );
    expect(text).toContain(
      'O personal trainer pode trocar o cartão ou pagar a fatura em aberto na tela Assinatura.'
    );
    expect(text).toContain(
      'Se o pagamento não for confirmado, a assinatura é encerrada, a fatura em aberto é cancelada e a conta passa para o plano gratuito, com os limites desse plano.'
    );
    expect(text).not.toContain('prazo de tolerância de 7');
  });

  it('explains plan changes, the founder price and card data handling', () => {
    const { container } = renderWithRouter(<Terms />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Mudança de plano. Ao mudar para um plano superior, a diferença proporcional ao restante do período é cobrada na hora, no cartão cadastrado, e o novo plano começa quando o pagamento é confirmado.'
    );
    expect(text).toContain(
      'Ao mudar para um plano inferior, o plano atual continua até o fim do período pago, e o novo valor passa a valer na renovação.'
    );
    expect(text).toContain(
      'Preço de fundador. Quando oferecido, vale somente para a primeira Assinatura da Plataforma, enquanto ela estiver ativa em um plano com esse preço.'
    );
    expect(text).toContain(
      'Dados do cartão. São informados diretamente à Stripe. A TeuFit não recebe nem armazena o número completo do cartão nem o código de segurança.'
    );
  });

  it('explains that a cancelled subscription can be reactivated until the paid period ends', () => {
    const { container } = renderWithRouter(<Terms />);
    const text = normalizedText(container);

    expect(text).toContain(
      'Até o fim do período pago, o personal trainer pode reativar a assinatura cancelada na tela Assinatura. Nada é cobrado na reativação, e a renovação automática volta a valer na data prevista.'
    );
  });
});
