import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ImagePreviewDialog } from './image-preview-dialog';

function renderPreview(onClose = vi.fn()) {
  render(
    <ImagePreviewDialog imageUrl='https://example.com/logo.png' alt='Acme Logo' onClose={onClose} />,
  );
  return onClose;
}

describe('ImagePreviewDialog', () => {
  it('renders the image and closes from the top-right close button', async () => {
    const onClose = renderPreview();

    expect(screen.getByRole('dialog', { name: 'Acme Logo大图预览' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Acme Logo' })).toHaveAttribute(
      'src',
      'https://example.com/logo.png',
    );

    await userEvent.click(screen.getByRole('button', { name: '关闭预览' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a click outside the image but stays open when the image is clicked', async () => {
    const onClose = renderPreview();

    await userEvent.click(screen.getByRole('img', { name: 'Acme Logo' }));
    expect(onClose).not.toHaveBeenCalled();

    const container = document.querySelector('.MuiDialog-container');
    expect(container).not.toBeNull();
    fireEvent.mouseDown(container as HTMLElement);
    fireEvent.click(container as HTMLElement);

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
