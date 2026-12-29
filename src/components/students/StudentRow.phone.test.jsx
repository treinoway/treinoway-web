import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import ListTable from '../ds/ListTable';
import StudentRow from './StudentRow';
import StudentsTable from './StudentsTable';
import { STUDENT_COLUMNS } from '../../constants/student';

const WHATSAPP_URL = /^https:\/\/wa\.me\/5511999998888(\?text=)?$/;
const MENU_LABEL = 'Ações de Gabriel Almeida';

const STUDENT = {
  id: 's1',
  firstName: 'Gabriel',
  lastName: 'Almeida',
  email: 'gabriel@example.com',
  billingStatus: 'ok',
  adherence: 75,
  adherenceCompleted: 3,
  adherenceExpected: 4,
  lastWorkoutAt: null,
};

// Renders one StudentRow for the given student inside its DS ListTable, with fresh handlers.
const renderRow = (student) => {
  const handlers = { onOpen: vi.fn(), onUnlink: vi.fn() };
  render(
    <ListTable nameLabel="Aluno" columns={STUDENT_COLUMNS}>
      <StudentRow student={student} {...handlers} />
    </ListTable>,
  );
  return handlers;
};

// Opens the row menu of the given student name.
const openMenu = (user, label = MENU_LABEL) => user.click(screen.getByRole('button', { name: label }));

describe('StudentRow — WhatsApp in the row menu (criterion 13)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists "Abrir no WhatsApp" as a row menu item for a student with phone', async () => {
    const user = userEvent.setup();
    renderRow({ ...STUDENT, phone: '+5511999998888' });

    await openMenu(user);

    const item = screen.getByRole('button', { name: 'Abrir no WhatsApp' });
    expect(item).toHaveClass('row-menu-item');
    expect(item).not.toHaveClass('row-menu-item--danger');
  });

  it('opens the student conversation on wa.me in a new tab without opening the student', async () => {
    const user = userEvent.setup();
    const { onOpen, onUnlink } = renderRow({ ...STUDENT, phone: '+5511999998888' });

    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Abrir no WhatsApp' }));

    expect(window.open).toHaveBeenCalledTimes(1);
    const [url, target] = window.open.mock.calls[0];
    expect(url).toMatch(WHATSAPP_URL);
    expect(target).toBe('_blank');
    expect(onOpen).not.toHaveBeenCalled();
    expect(onUnlink).not.toHaveBeenCalled();
  });

  it('keeps "Desvincular" in the menu next to the WhatsApp item', async () => {
    const user = userEvent.setup();
    const { onUnlink } = renderRow({ ...STUDENT, phone: '+5511999998888' });

    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Desvincular' }));

    expect(onUnlink).toHaveBeenCalledWith(expect.objectContaining({ id: 's1' }));
    expect(window.open).not.toHaveBeenCalled();
  });

  it.each([
    ['null', null],
    ['missing', undefined],
  ])('has no WhatsApp item when the phone is %s', async (_label, phone) => {
    const user = userEvent.setup();
    renderRow({ ...STUDENT, phone });

    await openMenu(user);

    expect(screen.getByRole('button', { name: 'Desvincular' })).toHaveClass('row-menu-item');
    expect(screen.queryByRole('button', { name: 'Abrir no WhatsApp' })).not.toBeInTheDocument();
  });

  it('offers WhatsApp only on the rows of students with phone in the list', async () => {
    const user = userEvent.setup();
    const withPhone = { ...STUDENT, phone: '+5511999998888' };
    const withoutPhone = { ...STUDENT, id: 's2', firstName: 'Bruna', lastName: 'Costa', email: 'bruna@example.com', phone: null };
    render(<StudentsTable students={[withPhone, withoutPhone]} onOpen={vi.fn()} onUnlink={vi.fn()} />);

    await openMenu(user, 'Ações de Bruna Costa');
    expect(screen.queryByRole('button', { name: 'Abrir no WhatsApp' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await openMenu(user, MENU_LABEL);
    expect(screen.getByRole('button', { name: 'Abrir no WhatsApp' })).toHaveClass('row-menu-item');
  });
});
