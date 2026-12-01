import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import ImageFileUpload from './ImageFileUpload';

const MB = 1024 * 1024;
const PREVIEW_NAME = 'Pré-visualização da imagem';
const INVALID_TYPE = 'Formato não suportado. Use JPG, PNG ou WEBP.';
const TOO_LARGE = 'A imagem deve ter no máximo 2 MB.';

// Builds an image file with a given size and type without allocating its bytes.
const imageFile = (size = 1024, type = 'image/png', name = 'banner.png') => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

// Mounts the picker with a spy handler; `props` override the defaults.
const renderUpload = (props = {}) => {
  const onFileSelect = vi.fn();
  render(<ImageFileUpload onFileSelect={onFileSelect} {...props} />);
  return { onFileSelect };
};

// Returns the (possibly hidden) file input.
const getInput = () => screen.getByLabelText('Selecionar imagem');

describe('ImageFileUpload', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:local-preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('renders an image-only file input for jpeg, png and webp', () => {
    renderUpload();

    const input = getInput();
    expect(input).toHaveAttribute('type', 'file');
    expect(input).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
  });

  it('shows the preview of currentUrl', () => {
    renderUpload({ currentUrl: 'https://cdn.example/banners/current.png' });

    expect(screen.getByRole('img', { name: PREVIEW_NAME })).toHaveAttribute('src', 'https://cdn.example/banners/current.png');
  });

  it('shows no preview without currentUrl or a picked file', () => {
    renderUpload();

    expect(screen.queryByRole('img', { name: PREVIEW_NAME })).not.toBeInTheDocument();
  });

  it.each([
    ['image/jpeg', 'a.jpg'],
    ['image/png', 'a.png'],
    ['image/webp', 'a.webp'],
  ])('accepts %s of exactly 2 MB, calls onFileSelect with the file and previews it', async (type, name) => {
    const user = userEvent.setup();
    const { onFileSelect } = renderUpload();
    const file = imageFile(2 * MB, type, name);

    await user.upload(getInput(), file);

    expect(onFileSelect).toHaveBeenCalledWith(file);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: PREVIEW_NAME })).toHaveAttribute('src', 'blob:local-preview');
  });

  it('rejects an unsupported type with a message and does not call onFileSelect', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { onFileSelect } = renderUpload();

    await user.upload(getInput(), imageFile(1024, 'image/gif', 'a.gif'));

    expect(screen.getByRole('alert')).toHaveTextContent(INVALID_TYPE);
    expect(onFileSelect).not.toHaveBeenCalled();
  });

  it('rejects a file over 2 MB with a message and does not call onFileSelect', async () => {
    const user = userEvent.setup();
    const { onFileSelect } = renderUpload();

    await user.upload(getInput(), imageFile(2 * MB + 1));

    expect(screen.getByRole('alert')).toHaveTextContent(TOO_LARGE);
    expect(onFileSelect).not.toHaveBeenCalled();
  });

  it('clears the error after a valid file is picked', async () => {
    const user = userEvent.setup();
    const { onFileSelect } = renderUpload();

    await user.upload(getInput(), imageFile(3 * MB));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await user.upload(getInput(), imageFile(1024));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onFileSelect).toHaveBeenCalledTimes(1);
  });

  it('disables the input when disabled', () => {
    renderUpload({ disabled: true });

    expect(getInput()).toBeDisabled();
  });
});
