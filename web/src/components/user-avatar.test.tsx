import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UserAvatar } from './user-avatar';

describe('UserAvatar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the default AccountCircleIcon when the server url is empty', () => {
    render(<UserAvatar avatar={null} alt='张三' sx={{ width: 33, height: 33 }} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('AccountCircleIcon')).toBeInTheDocument();
  });

  it('treats blank urls as empty', () => {
    render(<UserAvatar avatar='   ' alt='张三' />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('AccountCircleIcon')).toBeInTheDocument();
  });

  it('renders the server image when a url is present', () => {
    render(<UserAvatar avatar='https://example.com/a.png' alt='张三' />);

    expect(screen.getByRole('img', { name: '张三' })).toHaveAttribute('src', 'https://example.com/a.png');
    expect(screen.queryByTestId('AccountCircleIcon')).not.toBeInTheDocument();
  });

  it('falls back to the default icon when the image url cannot be resolved', async () => {
    // Simulate a broken image: the probe Image fires onerror for every src.
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          setTimeout(() => this.onerror?.(), 0);
        }
      },
    );

    render(<UserAvatar avatar='https://example.com/broken.png' alt='张三' />);

    await waitFor(() => expect(screen.getByTestId('AccountCircleIcon')).toBeInTheDocument());
    expect(screen.queryByRole('img', { name: '张三' })).not.toBeInTheDocument();
  });
});
