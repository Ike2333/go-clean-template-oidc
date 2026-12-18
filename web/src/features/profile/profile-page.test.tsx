import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { FeedbackContext } from '../../components/feedback';
import type { MeResp } from '../../lib/api-types';
import ProfilePage from './profile-page';

const signedInUser: MeResp = {
  id: 1,
  username: 'admin',
  alias: '管理员',
  profile: '系统管理员',
  avatar: null,
  email: 'admin@example.com',
  isDefaultPassword: false,
  superAdmin: true,
  privileged: true,
  currentOrganization: {
    id: 1,
    code: 'global',
    name: 'Global',
    logo: null,
    description: null,
    status: 'ENABLED',
  },
  organizations: [],
  permissions: [],
};

function renderProfile() {
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: signedInUser,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(async () => false),
    reloadUser: vi.fn(async () => signedInUser),
    updateProfile: vi.fn(async () => signedInUser),
    changePassword: vi.fn(),
    switchOrganization: vi.fn(async () => signedInUser),
  };

  return render(
    <MemoryRouter initialEntries={['/profile']}>
      <AuthContext.Provider value={auth}>
        <FeedbackContext.Provider value={vi.fn()}>
          <ProfilePage />
        </FeedbackContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

describe('ProfilePage', () => {
  it('renders the username field as disabled and prevents it from receiving focus', async () => {
    renderProfile();

    const usernameInput = screen.getByLabelText('用户名');
    expect(usernameInput).toHaveValue('admin');
    expect(usernameInput).toBeDisabled();
    expect(usernameInput).toHaveAttribute('tabindex', '-1');

    await userEvent.click(usernameInput);
    expect(usernameInput).not.toHaveFocus();
  });
});
