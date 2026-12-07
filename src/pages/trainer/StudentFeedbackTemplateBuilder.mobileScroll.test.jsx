import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';
import api from '../../api/axios';
import StudentFeedbackTemplateBuilder from './StudentFeedbackTemplateBuilder';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('../../contexts/ToastContext', () => ({
  ToastProvider: ({ children }) => children,
  useToast: () => ({ showToast: vi.fn() }),
}));

const TEMPLATES_URL = '/trainer/student-feedbacks/templates';

// Question with the fields of the template API.
const buildQuestion = (id, order, text) => ({
  id,
  order,
  text,
  helpText: null,
  type: 'score',
  typeLabel: 'Nota',
  pillar: 'training_adherence',
  pillarLabel: 'Adesão (treino)',
  required: true,
  condition: null,
  invertScore: false,
  minLabel: 'Ruim',
  maxLabel: 'Ótimo',
});

const TEMPLATE = {
  id: 'tpl-2',
  name: 'Avaliação mensal',
  isGeneral: false,
  version: 2,
  hasRequests: false,
  milestones: ['D30'],
  questions: [
    buildQuestion('q-1', 1, 'Como foi sua semana?'),
    buildQuestion('q-2', 2, 'Como está seu sono?'),
    buildQuestion('q-3', 3, 'Quer contar mais alguma coisa?'),
  ],
};

// Stubs matchMedia so min-width queries at or below `width` match.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    return {
      matches: Number.isFinite(min) ? width >= min : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    };
  }));
};

// Renders the builder of the own template and waits for it to load.
const renderBuilder = async () => {
  render(
    <MemoryRouter initialEntries={[`${TEMPLATES_URL}/${TEMPLATE.id}`]}>
      <Routes>
        <Route path="/trainer/student-feedbacks/templates/:id" element={<StudentFeedbackTemplateBuilder />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('textbox', { name: 'Nome do modelo' });
};

// Selects the question with the given text from the list.
const selectQuestion = (user, text) =>
  user.click(within(screen.getByRole('list', { name: 'Perguntas' })).getByRole('button', { name: (name) => name.includes(text) }));

let scrolledElements;

beforeEach(() => {
  vi.clearAllMocks();
  scrolledElements = [];
  // why: jsdom has no scrollIntoView; record the element each call scrolls.
  Element.prototype.scrollIntoView = vi.fn(function recordScroll() {
    scrolledElements.push(this);
  });
  api.get.mockImplementation((url) =>
    url === `${TEMPLATES_URL}/${TEMPLATE.id}`
      ? Promise.resolve({ data: { template: TEMPLATE } })
      : Promise.reject(new Error(`unexpected GET ${url}`)));
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
  vi.unstubAllGlobals();
});

describe('StudentFeedbackTemplateBuilder — selecting a question on a phone', () => {
  it('scrolls the question editor into view after the trainer picks a question', async () => {
    stubViewport(375);
    const user = userEvent.setup();
    await renderBuilder();

    await selectQuestion(user, 'Como está seu sono?');

    const editorHeading = await screen.findByRole('heading', { name: 'Pergunta 2' });
    await waitFor(() => expect(scrolledElements.some((element) => element.contains(editorHeading))).toBe(true));
  });

  it('does not scroll on load, before the trainer picks anything', async () => {
    stubViewport(375);
    await renderBuilder();

    expect(scrolledElements).toHaveLength(0);
  });

  it('does not scroll on desktop, where the editor sits beside the list', async () => {
    stubViewport(1280);
    const user = userEvent.setup();
    await renderBuilder();

    await selectQuestion(user, 'Como está seu sono?');
    await screen.findByRole('heading', { name: 'Pergunta 2' });

    expect(scrolledElements).toHaveLength(0);
  });
});
