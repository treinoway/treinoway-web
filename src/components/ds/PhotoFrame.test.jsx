import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, within } from '../../test/test-utils';
import PhotoFrame from './PhotoFrame';

const DS = { PhotoFrame: 'photo-frame' };

const SRC = 'https://files.test/front.jpg';
const ALT = 'Frente, 30 dias';
const LOAD_FAILED = 'Não foi possível carregar a foto';
const ENLARGE = { name: 'Ampliar foto: Frente, 30 dias' };

describe('PhotoFrame', () => {
  it('renders the image with its alt inside the frame root, lazy and without sending a referrer', () => {
    const { container } = render(<PhotoFrame src={SRC} alt={ALT} />);

    const image = screen.getByAltText(ALT);
    expect(container.firstElementChild).toHaveClass(DS.PhotoFrame);
    expect(container.firstElementChild).toContainElement(image);
    expect(image.tagName).toBe('IMG');
    expect(image).toHaveAttribute('src', SRC);
    expect(image).toHaveAttribute('loading', 'lazy');
    expect(image).toHaveAttribute('referrerpolicy', 'no-referrer');
  });

  it('renders the caption node inside the frame', () => {
    const { container } = render(<PhotoFrame src={SRC} alt={ALT} caption={<span>30 dias · 26/11 · câmera do app</span>} />);

    expect(within(container.firstElementChild).getByText('30 dias · 26/11 · câmera do app')).toBeInTheDocument();
  });

  it('has no button when onOpen is not given', () => {
    render(<PhotoFrame src={SRC} alt={ALT} />);

    expect(screen.getByAltText(ALT)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('puts the image inside an "Ampliar foto" button that calls onOpen when onOpen is given', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(<PhotoFrame src={SRC} alt={ALT} onOpen={onOpen} />);

    const button = screen.getByRole('button', ENLARGE);
    expect(button).toContainElement(screen.getByAltText(ALT));
    expect(onOpen).not.toHaveBeenCalled();
    await user.click(button);

    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('calls onError when the image fails to load', () => {
    const onError = vi.fn();
    render(<PhotoFrame src={SRC} alt={ALT} onError={onError} />);

    fireEvent.error(screen.getByAltText(ALT));

    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('does not show the load failure text while the image is not marked as failed', () => {
    render(<PhotoFrame src={SRC} alt={ALT} />);

    expect(screen.getByAltText(ALT)).toBeInTheDocument();
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it('shows "Não foi possível carregar a foto" instead of the image and of the button when failed, keeping the caption', () => {
    const { container } = render(<PhotoFrame src={SRC} alt={ALT} failed onOpen={() => {}} caption="30 dias · 26/11" />);

    const frame = container.firstElementChild;
    expect(frame).toHaveClass(DS.PhotoFrame);
    expect(within(frame).getByText(LOAD_FAILED)).toBeInTheDocument();
    expect(within(frame).getByText('30 dias · 26/11')).toBeInTheDocument();
    expect(screen.queryByAltText(ALT)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the empty label, without image or button, when there is no src', () => {
    const { container } = render(<PhotoFrame alt={ALT} emptyLabel="Sem foto" onOpen={() => {}} />);

    const frame = container.firstElementChild;
    expect(frame).toHaveClass(DS.PhotoFrame);
    expect(within(frame).getByText('Sem foto')).toBeInTheDocument();
    expect(screen.queryByAltText(ALT)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it('does not show the empty label when there is a src', () => {
    render(<PhotoFrame src={SRC} alt={ALT} emptyLabel="Sem foto" />);

    expect(screen.getByAltText(ALT)).toBeInTheDocument();
    expect(screen.queryByText('Sem foto')).not.toBeInTheDocument();
  });
});
