import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvatarCropDialog } from './avatar-crop-dialog';

/** jsdom never decodes images, so fire onload synchronously for the crop editor. */
class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 640;
  naturalHeight = 480;
  private currentSrc = '';

  get src() {
    return this.currentSrc;
  }

  set src(value: string) {
    this.currentSrc = value;
    queueMicrotask(() => this.onload?.());
  }
}

class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function renderDialog(props: Partial<Parameters<typeof AvatarCropDialog>[0]> = {}) {
  return render(
    <AvatarCropDialog
      imageUrl='blob:preview'
      onClose={vi.fn()}
      onUpload={vi.fn().mockResolvedValue(undefined)}
      {...props}
    />,
  );
}

describe('AvatarCropDialog', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', FakeImage);
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('draws the inscribed circular guide for avatars', async () => {
    renderDialog();

    expect(await screen.findByTestId('crop-circle-guide')).toBeInTheDocument();
    expect(screen.queryByTestId('crop-square-guide')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '裁剪头像' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '上传头像' })).toBeInTheDocument();
  });

  it('shows a plain square frame when cropping an organization logo', async () => {
    renderDialog({ title: '裁剪组织 Logo', shape: 'square' });

    expect(await screen.findByTestId('crop-square-guide')).toBeInTheDocument();
    expect(screen.queryByTestId('crop-circle-guide')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '裁剪组织 Logo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '上传 Logo' })).toBeInTheDocument();
    expect(screen.getByText(/正方形裁剪区即为组织 Logo 预览/)).toBeInTheDocument();
  });
});
