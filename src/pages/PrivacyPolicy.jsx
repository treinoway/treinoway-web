import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';

const PrivacyPolicy = () => {
  return (
    <div className="legal-page">
      <header className="legal-header">
        <div className="legal-header-inner">
          <Link to="/login" className="legal-brand-link" aria-label="Ir para o login">
            <img src="/img/teufit-lockup.png" alt="TeuFit" className="legal-brand-logo" />
          </Link>
          <Link to="/login" className="legal-back-link">Entrar na plataforma</Link>
        </div>
      </header>

      <main className="legal-main">
        <div className="legal-container">

          <div className="legal-hero">
            <div className="legal-hero-icon" aria-hidden="true">
              <Shield size={32} strokeWidth={2} />
            </div>
            <div className="legal-hero-text">
              <p className="legal-eyebrow type-overline">Política de Privacidade</p>
              <h1 className="legal-title type-h1">Privacidade e proteção de dados</h1>
              <p className="legal-last-updated type-body">Última atualização: 30 de dezembro de 2026</p>
            </div>
          </div>

          <div className="legal-body">

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">1. Introdução — quem somos</h2>
              <p>
                A <strong>TeuFit</strong> é uma plataforma de acompanhamento de treino online que conecta
                personal trainers e seus alunos. Por meio de nossos aplicativos e serviços web, o personal
                trainer pode montar, ajustar e acompanhar o progresso dos treinos dos alunos, enquanto o
                aluno executa e registra seus treinos de forma estruturada.
              </p>
              <p>
                Esta Política de Privacidade descreve como a TeuFit coleta, usa, armazena e protege os
                dados pessoais de nossos usuários, em conformidade com a Lei Geral de Proteção de Dados
                Pessoais (LGPD — Lei 13.709/2018).
              </p>
              <p>
                Ao utilizar a plataforma TeuFit, você concorda com as práticas descritas nesta política.
                Caso não concorde, interrompa o uso dos nossos serviços e entre em contato conosco para
                solicitar a exclusão dos seus dados.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">2. Dados que coletamos</h2>
              <p>
                Coletamos dados pessoais necessários para a prestação do serviço de acompanhamento de
                treino. As categorias são:
              </p>

              <h3 className="legal-subsection-title type-h4">2.1 Dados de cadastro</h3>
              <ul className="legal-list">
                <li>Nome completo;</li>
                <li>Endereço de e-mail;</li>
                <li>Data de nascimento;</li>
                <li>Gênero;</li>
                <li>
                  Endereço completo (logradouro, número, complemento, bairro, cidade, estado e CEP),
                  quando informado;
                </li>
                <li>
                  Perfis em redes sociais e aplicativos de mensagem (Instagram, WhatsApp, X,
                  Facebook, Threads, LinkedIn e YouTube), quando informados voluntariamente. O
                  contato de WhatsApp constitui número de telefone;
                </li>
                <li>
                  Foto de avatar do perfil — imagem de identificação da conta, distinta das fotos de
                  progresso corporal descritas no item 2.4 e não classificada como dado pessoal sensível;
                </li>
                <li>Informações de autenticação (senha criptografada via provedor de identidade).</li>
              </ul>

              <h3 className="legal-subsection-title type-h4">2.2 Dados pessoais sensíveis — anamnese e saúde</h3>
              <p>
                A TeuFit coleta informações de saúde e físicas por meio do formulário de anamnese,
                preenchido pelo aluno a pedido do personal trainer. Esses dados são classificados como
                {' '}<strong>dados pessoais sensíveis</strong> nos termos do artigo 5.º, inciso II, e do
                artigo 11 da LGPD, e recebem tratamento especialmente cuidadoso:
              </p>
              <ul className="legal-list">
                <li>Peso e altura;</li>
                <li>Histórico de saúde e condições médicas relevantes;</li>
                <li>Lesões, limitações físicas e restrições de movimento;</li>
                <li>Objetivos de treino e composição corporal;</li>
                <li>Nível de condicionamento físico atual;</li>
                <li>Medicamentos em uso e orientações médicas, quando informados voluntariamente pelo aluno.</li>
              </ul>
              <p>
                Esses dados são coletados exclusivamente com o consentimento expresso do titular (art. 11,
                inciso I, LGPD) e utilizados unicamente para a prestação do serviço de personal training
                contratado pelo aluno com o seu personal trainer.
              </p>

              <h3 className="legal-subsection-title type-h4">2.3 Dados de treino e execução</h3>
              <ul className="legal-list">
                <li>Registros de séries, repetições e carga de cada exercício executado;</li>
                <li>Sessões de treino (data, duração, treino realizado);</li>
                <li>Índice de esforço percebido (RPE) e notas de execução;</li>
                <li>Histórico de progressão em exercícios específicos.</li>
              </ul>

              <h3 className="legal-subsection-title type-h4">2.4 Fotos de progresso</h3>
              <p>
                Caso o aluno ou o personal trainer opte por registrar fotos de progresso corporal, essas
                imagens são tratadas como dados pessoais sensíveis, armazenadas de forma segura e
                acessíveis apenas ao próprio aluno e ao seu personal trainer responsável.
              </p>

              <h3 className="legal-subsection-title type-h4">2.5 Dados de uso e navegação</h3>
              <ul className="legal-list">
                <li>Endereço IP e identificadores de dispositivo;</li>
                <li>Informações de sessão e autenticação;</li>
                <li>Registros de acesso (logs) para segurança e auditoria;</li>
                <li>
                  Eventos de uso do aplicativo e relatórios de falha coletados por ferramentas de
                  <em> analytics</em> e diagnóstico, conforme detalhado na Seção 11.
                </li>
              </ul>

              <h3 className="legal-subsection-title type-h4">2.6 Dados de assinatura e pagamento (personal trainer)</h3>
              <p>
                Plano contratado, ciclo, datas, valores e status de pagamento. O cartão é informado
                diretamente à Stripe. A TeuFit só tem acesso à bandeira, aos quatro últimos dígitos e à
                validade.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">3. Como e por que usamos seus dados (finalidade)</h2>
              <p>Utilizamos os dados pessoais coletados exclusivamente para as seguintes finalidades:</p>
              <ul className="legal-list">
                <li>
                  <strong>Prestação do serviço:</strong> permitir que o personal trainer crie, ajuste e
                  acompanhe o plano de treino do aluno;
                </li>
                <li>
                  <strong>Execução de treinos:</strong> permitir que o aluno registre e acompanhe a execução
                  dos treinos no aplicativo;
                </li>
                <li>
                  <strong>Análises e relatórios de progresso:</strong> gerar gráficos e estatísticas de
                  evolução para o aluno e para o personal trainer;
                </li>
                <li>
                  <strong>Recursos de inteligência artificial:</strong> utilizar os dados de treino e anamnese
                  para gerar sugestões e análises automatizadas de treino dentro da plataforma — sempre com o
                  aluno e o personal trainer no controle das decisões finais;
                </li>
                <li>
                  <strong>Comunicação:</strong> enviar notificações e avisos relacionados ao serviço;
                </li>
                <li>
                  <strong>Cobrança da Assinatura da Plataforma:</strong> processar pagamentos, renovações,
                  reembolsos e contestações do personal trainer, com base na execução de contrato;
                </li>
                <li>
                  <strong>Segurança:</strong> prevenir fraudes, acessos não autorizados e garantir a
                  integridade da plataforma;
                </li>
                <li>
                  <strong>Cumprimento de obrigações legais</strong> quando exigido pela legislação brasileira.
                </li>
              </ul>
              <p>
                Não utilizamos seus dados pessoais para publicidade de terceiros, venda de cadastros ou
                qualquer finalidade incompatível com a prestação do serviço descrito acima.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">4. Base legal para o tratamento</h2>
              <p>O tratamento de dados na TeuFit é fundamentado nas seguintes hipóteses legais da LGPD:</p>
              <ul className="legal-list">
                <li>
                  <strong>Consentimento (art. 7.º, inciso I; art. 11, inciso I):</strong> para dados pessoais
                  sensíveis de saúde coletados na anamnese e para fotos de progresso, o tratamento é condicionado
                  ao consentimento expresso e específico do titular;
                </li>
                <li>
                  <strong>Execução de contrato (art. 7.º, inciso V):</strong> para os dados necessários à
                  prestação do serviço de personal training (cadastro, dados de treino, comunicações do serviço);
                </li>
                <li>
                  <strong>Legítimo interesse (art. 7.º, inciso IX):</strong> para fins de segurança,
                  prevenção de fraudes e melhoria da plataforma, sempre observados os direitos e expectativas
                  dos titulares;
                </li>
                <li>
                  <strong>Cumprimento de obrigação legal (art. 7.º, inciso II):</strong> quando exigido
                  por autoridade competente ou legislação aplicável.
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">5. Compartilhamento de dados</h2>
              <p>A TeuFit compartilha dados pessoais apenas nas seguintes situações:</p>
              <ul className="legal-list">
                <li>
                  <strong>Com o personal trainer responsável:</strong> o aluno tem ciência de que seu personal
                  trainer acessa os dados de anamnese, treino, progresso e histórico de execução para
                  prestar o serviço de acompanhamento;
                </li>
                <li>
                  <strong>Com provedores de infraestrutura:</strong> empresas que prestam serviços de
                  hospedagem em nuvem, banco de dados e autenticação (como Firebase/Google) necessários
                  para o funcionamento da plataforma — esses provedores atuam como operadores sob
                  contrato de proteção de dados compatível com a LGPD;
                </li>
                <li>
                  <strong>Com a Stripe, nossa processadora de pagamentos:</strong> quando o personal
                  trainer contrata um plano, enviamos nome, e-mail e um identificador interno da conta. A
                  Stripe coleta os dados do cartão e os trata também segundo a sua própria{' '}
                  <a
                    href="https://stripe.com/privacy"
                    className="legal-contact-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    política de privacidade
                  </a>
                  , o que pode incluir o tratamento em outros países. Dados de alunos não são enviados à
                  Stripe;
                </li>
                <li>
                  <strong>Com ferramentas de medição do Google:</strong> na versão web, o Google Analytics
                  e o Google Ads recebem dados técnicos de navegação para medir o uso da plataforma e o
                  resultado das campanhas da própria TeuFit, conforme a Seção 11.3;
                </li>
                <li>
                  <strong>Com serviços de inteligência artificial:</strong> modelos de IA utilizados
                  internamente pela TeuFit para gerar sugestões de treino. Os dados são processados de
                  acordo com as políticas de privacidade dos respectivos provedores;
                </li>
                <li>
                  <strong>Por obrigação legal:</strong> quando exigido por lei, decisão judicial ou
                  determinação de autoridade competente.
                </li>
              </ul>
              <p>
                <strong>A TeuFit não vende, aluga nem comercializa dados pessoais de nenhum usuário.</strong>
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">6. Armazenamento e segurança</h2>
              <p>
                Os dados pessoais são armazenados em servidores seguros, com controle de acesso,
                criptografia em trânsito (TLS) e em repouso. Adotamos medidas técnicas e organizacionais
                adequadas para proteger os dados contra acesso não autorizado, perda, alteração ou
                divulgação indevida.
              </p>
              <p>
                Dados de saúde (anamnese) e fotos de progresso recebem controle de acesso adicional:
                apenas o próprio aluno e o personal trainer responsável por aquele aluno podem acessá-los.
              </p>
              <p>
                Em caso de incidente de segurança que possa gerar risco ou dano relevante aos titulares,
                a TeuFit notificará a Autoridade Nacional de Proteção de Dados (ANPD) e os titulares
                afetados, conforme previsto no art. 48 da LGPD.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">7. Direitos do titular (LGPD, art. 18)</h2>
              <p>
                Você, como titular dos dados, tem os seguintes direitos garantidos pela LGPD, que podem
                ser exercidos a qualquer momento mediante solicitação ao nosso encarregado (DPO):
              </p>
              <ul className="legal-list">
                <li>
                  <strong>Confirmação e acesso:</strong> confirmar a existência de tratamento e acessar os
                  dados que mantemos sobre você;
                </li>
                <li>
                  <strong>Correção:</strong> solicitar a correção de dados incompletos, inexatos ou
                  desatualizados;
                </li>
                <li>
                  <strong>Anonimização, bloqueio ou eliminação:</strong> solicitar a anonimização, o
                  bloqueio ou a eliminação de dados desnecessários, excessivos ou tratados em
                  desconformidade com a LGPD;
                </li>
                <li>
                  <strong>Portabilidade:</strong> solicitar a portabilidade dos seus dados para outro
                  fornecedor de serviço, observados os segredos comerciais e industriais;
                </li>
                <li>
                  <strong>Eliminação:</strong> solicitar a eliminação dos dados pessoais tratados com base
                  no seu consentimento, ressalvadas as hipóteses de guarda obrigatória por lei;
                </li>
                <li>
                  <strong>Informação sobre compartilhamento:</strong> obter informações sobre com quais
                  entidades públicas e privadas a TeuFit compartilha seus dados;
                </li>
                <li>
                  <strong>Informação sobre não consentir:</strong> ser informado sobre a possibilidade
                  de não fornecer o consentimento e sobre as consequências da negativa;
                </li>
                <li>
                  <strong>Revogação do consentimento:</strong> revogar o consentimento a qualquer momento
                  por procedimento gratuito e facilitado, sem prejuízo da licitude do tratamento realizado
                  anteriormente à revogação;
                </li>
                <li>
                  <strong>Oposição:</strong> opor-se a tratamento realizado com fundamento em outra base
                  legal que não o consentimento, em caso de descumprimento da LGPD;
                </li>
                <li>
                  <strong>Revisão de decisões automatizadas:</strong> solicitar revisão de decisões tomadas
                  unicamente com base em tratamento automatizado de dados pessoais.
                </li>
              </ul>
              <p>
                Para exercer qualquer um desses direitos, entre em contato com nosso encarregado pelo
                e-mail indicado na seção 13 desta política. Atenderemos sua solicitação no prazo previsto
                pela LGPD.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">8. Retenção de dados</h2>
              <p>
                Os dados pessoais são mantidos pelo tempo necessário para a prestação do serviço e para
                o cumprimento de obrigações legais:
              </p>
              <ul className="legal-list">
                <li>
                  <strong>Dados de conta e cadastro:</strong> mantidos enquanto a conta estiver ativa.
                  Após o encerramento da conta, os dados são eliminados ou anonimizados em até 90 dias,
                  salvo obrigação legal de guarda por prazo maior;
                </li>
                <li>
                  <strong>Dados de saúde e anamnese:</strong> mantidos enquanto a relação entre aluno e
                  personal trainer estiver ativa na plataforma. O aluno pode solicitar a exclusão a
                  qualquer momento;
                </li>
                <li>
                  <strong>Logs de acesso e segurança:</strong> mantidos por 6 meses, conforme
                  determinação do Marco Civil da Internet (Lei 12.965/2014).
                </li>
              </ul>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">9. Exclusão de conta e de dados pessoais</h2>
              <p>
                Você pode solicitar a exclusão da sua conta e de todos os dados pessoais associados a
                qualquer momento, de forma gratuita, por qualquer dos canais abaixo:
              </p>
              <ul className="legal-list">
                <li>
                  <strong>Pelo aplicativo:</strong> acesse a área de configurações ou perfil da conta e
                  selecione a opção <strong>Excluir conta</strong>. A solicitação será processada
                  imediatamente após a confirmação;
                </li>
                <li>
                  <strong>Por e-mail:</strong> envie uma solicitação para{' '}
                  <a
                    href="mailto:contato@teufit.com.br"
                    className="legal-contact-link"
                  >
                    contato@teufit.com.br
                  </a>
                  {' '}com o assunto &ldquo;Exclusão de conta&rdquo;. Responderemos e processaremos a solicitação
                  no prazo de até 15 dias úteis.
                </li>
              </ul>
              <p>
                Após a exclusão da conta, os seguintes dados serão eliminados ou anonimizados em até
                90 dias:
              </p>
              <ul className="legal-list">
                <li>Dados de cadastro (nome, e-mail, data de nascimento);</li>
                <li>Dados de anamnese e saúde;</li>
                <li>Fotos de progresso;</li>
                <li>Histórico de treinos e registros de execução.</li>
              </ul>
              <p>
                Excepcionalmente, logs de acesso são retidos por 6 meses após a exclusão da conta,
                conforme obrigação legal estabelecida pelo Marco Civil da Internet (Lei 12.965/2014,
                art. 15). Decorrido esse prazo, os logs também são eliminados de forma definitiva.
              </p>
              <p>
                Também excepcionalmente, os <strong>registros de assinatura e de cobrança</strong> —
                plano contratado, ciclo, datas, valores e status de pagamento — são retidos após a
                exclusão da conta pelo prazo exigido pela legislação fiscal e contábil aplicável,{' '}
                <strong>de forma desvinculada dos demais dados pessoais</strong> eliminados. Esses
                registros são conservados exclusivamente para cumprimento de obrigação legal e
                regulatória (art. 7.º, inciso II, da LGPD) e não são utilizados para nenhuma outra
                finalidade.
              </p>
              <p>
                A exclusão de conta é irreversível. Caso deseje retomar o uso da plataforma após a
                exclusão, será necessário criar uma nova conta.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">10. Menores de idade</h2>
              <p>
                O cadastro na plataforma TeuFit exige idade mínima de <strong>18 anos</strong> para
                personal trainers, por serem eles quem contrata a Assinatura da Plataforma e presta
                serviço profissional, o que exige capacidade civil plena. Na condição de{' '}
                <strong>aluno</strong>, o cadastro é permitido a partir dos <strong>13 anos de
                idade</strong>. Os mesmos requisitos constam da Seção 3 dos nossos Termos e Condições de
                Uso.
              </p>
              <p>
                <strong>Não é permitido o cadastro de crianças menores de 13 anos.</strong> Para
                adolescentes entre 13 e 17 anos, o tratamento de dados pessoais ocorre em execução de
                contrato e <strong>no melhor interesse do adolescente</strong>, conforme o art. 14,{' '}
                <em>caput</em>, da LGPD. O § 1.º do art. 14, que exige consentimento específico e em
                destaque de pelo menos um dos pais ou do responsável legal, dirige-se ao tratamento de
                dados de <em>crianças</em> — pessoas de até 12 anos de idade, nos termos do Estatuto da
                Criança e do Adolescente —, faixa etária que a Plataforma não admite.
              </p>
              <p>
                Caso identifiquemos que coletamos dados de menor de idade sem o consentimento adequado,
                excluiremos essas informações imediatamente. Pais ou responsáveis que identifiquem essa
                situação devem entrar em contato pelo e-mail indicado na seção 13.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">11. Cookies, analytics e tecnologias de rastreamento</h2>
              <p>
                Esta seção aplica-se tanto à <strong>versão web</strong> quanto ao{' '}
                <strong>aplicativo móvel</strong> da TeuFit.
              </p>

              <h3 className="legal-subsection-title type-h4">11.1 Cookies e armazenamento local (versão web)</h3>
              <p>
                A versão web da TeuFit utiliza tecnologias padrão de armazenamento local (cookies e
                localStorage) para as seguintes finalidades:
              </p>
              <ul className="legal-list">
                <li>
                  <strong>Cookies estritamente necessários:</strong> manter a sessão autenticada do usuário
                  e garantir o funcionamento correto da plataforma. Não podem ser desativados;
                </li>
                <li>
                  <strong>Armazenamento local de sessão:</strong> armazenar tokens de autenticação de
                  forma segura no dispositivo do usuário para evitar logins repetidos.
                </li>
              </ul>

              <h3 className="legal-subsection-title type-h4">
                11.2 Analytics e diagnóstico de falhas (aplicativo móvel)
              </h3>
              <p>
                O aplicativo móvel da TeuFit utiliza os serviços <strong>Firebase Analytics</strong> e{' '}
                <strong>Firebase Crashlytics</strong>, fornecidos pelo Google, para medir o uso da
                Plataforma e diagnosticar falhas:
              </p>
              <ul className="legal-list">
                <li>
                  <strong>Firebase Analytics:</strong> registra eventos de uso e navegação no aplicativo,
                  associados a um <strong>identificador interno de usuário</strong> e a propriedades de
                  perfil — o papel na Plataforma (personal trainer ou aluno) e o status da conta —,
                  gravados após a autenticação;
                </li>
                <li>
                  <strong>Firebase Crashlytics:</strong> coleta relatórios de falhas e erros do
                  aplicativo, incluindo dados técnicos do dispositivo e o estado da aplicação no momento
                  da falha. A coleta é ativada na inicialização do aplicativo.
                </li>
              </ul>
              <p>
                A base legal desses tratamentos é o <strong>legítimo interesse</strong> (art. 7.º, inciso
                IX, da LGPD), nas finalidades de segurança, prevenção de fraudes e melhoria da plataforma
                já descritas na Seção 4 — e não o consentimento. Você pode exercer o direito de oposição
                previsto na Seção 7 desta política pelos canais indicados na Seção 13.
              </p>

              <h3 className="legal-subsection-title type-h4">
                11.3 Medição de visitas e de campanhas (versão web)
              </h3>
              <p>
                A versão web da TeuFit pode carregar o <strong>Google Tag Manager</strong>, que ativa o{' '}
                <strong>Google Analytics</strong> e a tag de conversão do <strong>Google Ads</strong>,
                ambos fornecidos pelo Google. Essas ferramentas usam cookies e identificadores para
                contar visitas, saber de onde vêm os novos cadastros e medir o resultado dos anúncios
                da própria TeuFit:
              </p>
              <ul className="legal-list">
                <li>
                  <strong>O que enviamos:</strong> apenas o nome de ações da conta, como &quot;conta
                  criada&quot; ou &quot;primeiro treino enviado&quot;, sem nome, e-mail, telefone, CPF ou dados
                  de saúde;
                </li>
                <li>
                  <strong>O que o Google recebe:</strong> dados técnicos de navegação, como endereço IP,
                  tipo de navegador e dispositivo, páginas visitadas e o endereço completo da página,
                  que em alguns casos contém identificadores internos da plataforma;
                </li>
                <li>
                  <strong>Como recusar:</strong> você pode bloquear ou apagar cookies nas configurações
                  do seu navegador, ou opor-se a esse tratamento pelos canais indicados na Seção 13.
                </li>
              </ul>
              <p>
                O Google trata esses dados também segundo a sua própria política de privacidade.{' '}
                <strong>Não vendemos dados pessoais</strong> e não os usamos para publicidade
                comportamental de terceiros: a medição serve apenas para avaliar e melhorar as
                campanhas da TeuFit.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">12. Alterações nesta política</h2>
              <p>
                Esta Política de Privacidade pode ser atualizada periodicamente para refletir mudanças
                no serviço, na legislação ou nas nossas práticas de proteção de dados. A data da última
                revisão está indicada no topo deste documento.
              </p>
              <p>
                Alterações significativas serão comunicadas por e-mail ou por notificação dentro da
                plataforma com pelo menos 15 dias de antecedência. O uso continuado da plataforma após
                a data de vigência das alterações indica a aceitação da política atualizada.
              </p>
            </section>

            <section className="legal-section">
              <h2 className="legal-section-title type-h2">13. Contato e encarregado pelo tratamento de dados (DPO)</h2>
              <p>
                Para exercer seus direitos como titular, esclarecer dúvidas sobre esta política ou
                reportar qualquer preocupação relacionada ao tratamento de dados pessoais, entre em
                contato com nosso Encarregado pelo Tratamento de Dados Pessoais (DPO):
              </p>
              <div className="legal-contact-block">
                <p><strong>TeuFit</strong></p>
                <p>
                  E-mail:{' '}
                  <a
                    href="mailto:contato@teufit.com.br"
                    className="legal-contact-link"
                  >
                    contato@teufit.com.br
                  </a>
                </p>
              </div>
              <p>
                Você também tem o direito de apresentar reclamação perante a Autoridade Nacional de
                Proteção de Dados (ANPD), caso entenda que seus direitos não foram atendidos.
              </p>
            </section>

          </div>
        </div>
      </main>

      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <span className="legal-footer-brand">TeuFit</span>
          <span className="legal-footer-sep" aria-hidden="true">·</span>
          <span className="legal-footer-copy">
            Política de Privacidade — Última atualização: 30 de dezembro de 2026
          </span>
          <span className="legal-footer-sep" aria-hidden="true">·</span>
          <Link to="/terms" className="legal-contact-link">Termos e Condições</Link>
          <span className="legal-footer-sep" aria-hidden="true">·</span>
          <Link to="/account-deletion" className="legal-contact-link">Exclusão de Conta</Link>
          <span className="legal-footer-sep" aria-hidden="true">·</span>
          <Link to="/login" className="legal-contact-link">Voltar para o login</Link>
        </div>
      </footer>
    </div>
  );
};

export default PrivacyPolicy;
