import PublicRounded from '@mui/icons-material/PublicRounded';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrganizationAvatar } from './organization-avatar';

describe('OrganizationAvatar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the default BusinessIcon when the server logo is empty', () => {
    render(<OrganizationAvatar variant='rounded' logo={null} alt='Acme' sx={{ width: 36, height: 36 }} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('BusinessIcon')).toBeInTheDocument();
  });

  it('treats blank logos as empty', () => {
    render(<OrganizationAvatar logo='   ' alt='Acme' />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTestId('BusinessIcon')).toBeInTheDocument();
  });

  it('renders the server logo when a url is present', () => {
    render(<OrganizationAvatar logo='https://example.com/logo.png' alt='Acme' />);

    expect(screen.getByRole('img', { name: 'Acme' })).toHaveAttribute('src', 'https://example.com/logo.png');
    expect(screen.queryByTestId('BusinessIcon')).not.toBeInTheDocument();
  });

  it('falls back to the default icon when the logo url cannot be resolved', async () => {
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

    render(<OrganizationAvatar logo='https://example.com/broken.png' alt='Acme' />);

    await waitFor(() => expect(screen.getByTestId('BusinessIcon')).toBeInTheDocument());
    expect(screen.queryByRole('img', { name: 'Acme' })).not.toBeInTheDocument();
  });

  it('supports a custom fallback such as the global-domain globe icon', () => {
    render(<OrganizationAvatar logo={null} alt='全局域' fallback={<PublicRounded />} />);

    expect(screen.getByTestId('PublicRoundedIcon')).toBeInTheDocument();
    expect(screen.queryByTestId('BusinessIcon')).not.toBeInTheDocument();
  });
});
