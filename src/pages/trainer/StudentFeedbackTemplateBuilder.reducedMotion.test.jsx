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
const PHONE_WIDTH = 375;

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
  ],
};

// Stubs matchMedia for a phone; "(prefers-reduced-motion: reduce)" matches when `reducedMotion`.
const stubPhone = ({ reducedMotion }) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    let matches = false;
    if (Number.isFinite(min)) matches = PHONE_WIDTH >= min;
    else if (/prefers-reduced-motion:\s*reduce/.test(query)) matches = reducedMotion;
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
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

// Options of the scrolls that brought the editor holding `heading` into view.
const editorScrollOptions = (heading) =>
  scrollCalls.filter(({ element }) => element.contains(heading)).map(({ options }) => options);

let scrollCalls;

beforeEach(() => {
  vi.clearAllMocks();
  scrollCalls = [];
  // why: jsdom has no scrollIntoView; record the element and options of each call.
  Element.prototype.scrollIntoView = vi.fn(function recordScroll(options) {
    scrollCalls.push({ element: this, options });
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

describe('StudentFeedbackTemplateBuilder — reveal scroll and reduced motion', () => {
  it('scrolls the editor into view smoothly by default', async () => {
    stubPhone({ reducedMotion: false });
    const user = userEvent.setup();
    await renderBuilder();

    await selectQuestion(user, 'Como está seu sono?');

    const heading = await screen.findByRole('heading', { name: 'Pergunta 2' });
    await waitFor(() => expect(editorScrollOptions(heading)).toEqual([{ behavior: 'smooth', block: 'start' }]));
  });

  it('jumps without animation when the trainer prefers reduced motion', async () => {
    stubPhone({ reducedMotion: true });
    const user = userEvent.setup();
    await renderBuilder();

    await selectQuestion(user, 'Como está seu sono?');

    const heading = await screen.findByRole('heading', { name: 'Pergunta 2' });
    await waitFor(() => expect(editorScrollOptions(heading)).toEqual([{ behavior: 'auto', block: 'start' }]));
  });

  it('scrolls again on every pick, including the question already shown', async () => {
    stubPhone({ reducedMotion: false });
    const user = userEvent.setup();
    await renderBuilder();

    await selectQuestion(user, 'Como está seu sono?');
    await selectQuestion(user, 'Como está seu sono?');

    const heading = await screen.findByRole('heading', { name: 'Pergunta 2' });
    await waitFor(() => expect(editorScrollOptions(heading)).toHaveLength(2));
  });
});
