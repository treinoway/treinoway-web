import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within, waitFor, act } from '../test/test-utils';
import ExerciseTemplateForm from './ExerciseTemplateForm';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockShowToast = vi.fn();

// Frame that places the form and the actions in two separate labelled groups, as a modal body and footer would.
const renderFrame = ({ form, actions }) => (
  <>
    <div role="group" aria-label="Corpo">{form}</div>
    <div role="group" aria-label="Rodapé">{actions}</div>
  </>
);

// Renders the form inside the frame (or bare, with `framed: false`) and returns its callbacks.
const renderForm = ({ framed = true, ...props } = {}) => {
  const onCancel = vi.fn();
  const onSuccess = vi.fn();
  render(
    <ExerciseTemplateForm
      onCancel={onCancel}
      onSuccess={onSuccess}
      renderFrame={framed ? renderFrame : undefined}
      {...props}
    />,
  );
  return { onCancel, onSuccess };
};

// Answers matchMedia with `coarse` for the pointer query and false for everything else.
const stubPointer = (coarse) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => ({
    matches: /pointer:\s*coarse/.test(query) ? coarse : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })));
};

// Lets mount effects (autoFocus, technique fetches) settle.
const settle = () => act(() => new Promise((resolve) => { setTimeout(resolve, 0); }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
  api.get.mockResolvedValue({ data: { data: [] } });
});

afterEach(() => vi.unstubAllGlobals());

describe('ExerciseTemplateForm — renderFrame', () => {
  it('renders Cancelar and Salvar outside the form, in the frame slot', () => {
    renderForm();

    const footer = screen.getByRole('group', { name: 'Rodapé' });
    const body = screen.getByRole('group', { name: 'Corpo' });
    expect(within(footer).getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
    expect(within(footer).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(body).queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument();
    expect(within(body).getByLabelText(/nome/i)).toBeInTheDocument();
  });

  it('Salvar outside the form still submits it and creates the exercise', async () => {
    const user = userEvent.setup();
    api.post.mockResolvedValue({ data: { id: 'tpl-1', name: 'Agachamento livre' } });
    const { onSuccess } = renderForm();

    await user.type(screen.getByLabelText(/nome/i), 'Agachamento livre');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/trainer/exercise-templates', { name: 'Agachamento livre', type: 'strength' }));
    expect(onSuccess).toHaveBeenCalledWith({ id: 'tpl-1', name: 'Agachamento livre' });
    expect(mockShowToast).toHaveBeenCalledWith('Exercício criado com sucesso!', 'success');
  });

  it('Salvar outside the form still runs the name validation', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o nome do exercício.');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('Salvar outside the form surfaces a save failure as an error toast', async () => {
    const user = userEvent.setup();
    api.post.mockRejectedValue(Object.assign(new Error('fail'), { userMessage: 'Não foi possível salvar.' }));
    const { onSuccess } = renderForm();

    await user.type(screen.getByLabelText(/nome/i), 'Agachamento livre');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Não foi possível salvar.', 'error'));
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('Cancelar outside the form calls onCancel without submitting', async () => {
    const user = userEvent.setup();
    const { onCancel } = renderForm();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(api.post).not.toHaveBeenCalled();
  });

  it('without renderFrame keeps the actions inside the form', () => {
    const { container } = render(<ExerciseTemplateForm onCancel={vi.fn()} />);

    expect(within(container.querySelector('form')).getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
  });
});

describe('ExerciseTemplateForm — name autofocus by pointer type', () => {
  it('does not focus the name field on a touch (coarse pointer) device', async () => {
    stubPointer(true);
    renderForm();
    await settle();

    expect(screen.getByLabelText(/nome/i)).not.toHaveFocus();
  });

  it('focuses the name field with a mouse (fine pointer)', async () => {
    stubPointer(false);
    renderForm();
    await settle();

    expect(screen.getByLabelText(/nome/i)).toHaveFocus();
  });

  it('does not focus the name field when editing, even with a mouse', async () => {
    stubPointer(false);
    renderForm({ exerciseTemplate: { id: 'tpl-1', name: 'Supino', type: 'strength' } });
    await settle();

    expect(screen.getByLabelText(/nome/i)).not.toHaveFocus();
  });
});

// Creates a promise plus its resolve/reject handles, to hold a request pending.
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

// Frame that also exposes the `saving` flag it receives as a status line.
const renderSavingFrame = ({ form, actions, saving }) => (
  <>
    {form}
    {actions}
    <p role="status" aria-label="Estado do envio">{saving ? 'enviando' : 'parado'}</p>
  </>
);

// The status line rendered from the frame's `saving` argument.
const savingStatus = () => screen.getByRole('status', { name: 'Estado do envio' });

// Types a name and clicks Salvar, leaving the request held by `request`.
const submitWith = async (user, request) => {
  api.post.mockReturnValue(request.promise);
  render(<ExerciseTemplateForm onCancel={vi.fn()} onSuccess={vi.fn()} renderFrame={renderSavingFrame} />);
  await user.type(screen.getByLabelText(/nome/i), 'Agachamento livre');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
};

describe('ExerciseTemplateForm — renderFrame saving flag', () => {
  it('passes saving false before any submit', () => {
    render(<ExerciseTemplateForm onCancel={vi.fn()} renderFrame={renderSavingFrame} />);

    expect(savingStatus()).toHaveTextContent('parado');
  });

  it('passes saving true while the request is pending and false after it succeeds', async () => {
    const user = userEvent.setup();
    const request = deferred();
    await submitWith(user, request);

    await waitFor(() => expect(savingStatus()).toHaveTextContent('enviando'));
    expect(api.post).toHaveBeenCalledTimes(1);

    await act(async () => { request.resolve({ data: { id: 'tpl-1', name: 'Agachamento livre' } }); });

    await waitFor(() => expect(savingStatus()).toHaveTextContent('parado'));
  });

  it('passes saving false again after the request fails', async () => {
    const user = userEvent.setup();
    const request = deferred();
    await submitWith(user, request);
    await waitFor(() => expect(savingStatus()).toHaveTextContent('enviando'));

    await act(async () => { request.reject(Object.assign(new Error('fail'), { userMessage: 'Não foi possível salvar.' })); });

    await waitFor(() => expect(savingStatus()).toHaveTextContent('parado'));
    expect(mockShowToast).toHaveBeenCalledWith('Não foi possível salvar.', 'error');
  });
});
