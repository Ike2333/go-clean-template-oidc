import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FeedbackContext } from '../components/feedback';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import type { MeResp, OrganizationBrief } from '../lib/api-types';
import { defaultPreferences, PreferencesContext } from '../theme/preferences';
import { AppLayout } from './app-layout';

const acme: OrganizationBrief = {
  id: 1,
  code: 'acme',
  name: 'Acme',
  logo: null,
  status: 'ENABLED',
};

const beta: OrganizationBrief = {
  id: 2,
  code: 'beta',
  name: 'Beta',
  logo: null,
  status: 'ENABLED',
};

const gamma: OrganizationBrief = {
  id: 3,
  code: 'gamma',
  name: 'Gamma',
  logo: null,
  status: 'ENABLED',
};

function userWith(organizations: OrganizationBrief[]): MeResp {
  return {
    id: 9,
    username: 'admin',
    alias: null,
    profile: null,
    avatar: null,
    email: null,
    isDefaultPassword: false,
    superAdmin: true,
    currentOrganization: acme,
    organizations,
    permissions: [],
  };
}

function renderLayout(initialUser: MeResp, refreshedUser: MeResp) {
  const notify = vi.fn();

  function Harness() {
    const [user, setUser] = useState(initialUser);
    const value: AuthContextValue = {
      status: 'authenticated',
      user,
      login: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
      reloadUser: vi.fn(async () => {
        setUser(refreshedUser);
        return refreshedUser;
      }),
      updateProfile: vi.fn(),
      changePassword: vi.fn(),
      switchOrganization: vi.fn(),
    };

    return (
      <AuthContext.Provider value={value}>
        <PreferencesContext.Provider
          value={{ preferences: defaultPreferences, updatePreferences: vi.fn() }}
        >
          <FeedbackContext.Provider value={notify}>
            <AppLayout />
          </FeedbackContext.Provider>
        </PreferencesContext.Provider>
      </AuthContext.Provider>
    );
  }

  return {
    notify,
    ...render(
      <MemoryRouter initialEntries={['/']}>
        <Harness />
      </MemoryRouter>,
    ),
  };
}

describe('AppLayout organization switcher', () => {
  it('renders the platform name as a text-only home link', () => {
    const user = userWith([acme]);
    renderLayout(user, user);
    const home = screen.getByRole('link', { name: '平台框架首页' });
    expect(home).toHaveTextContent('平台框架');
    expect(home.querySelector('svg')).toBeNull();
    expect(document.title).toContain('平台框架');
  });

  it('shows an unassigned account without switch targets', async () => {
    const user = { ...userWith([]), superAdmin: false, privileged: false, currentOrganization: null };
    renderLayout(user, user);
    expect(screen.getByText('未加入组织')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '切换组织' }));
    expect(screen.getByRole('menuitem', { name: '没有可切换的组织' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows the global domain with its customized name and logo for a privileged account', () => {
    const global = { ...acme, id: 12, code: 'global', name: '平台总控', logo: 'https://example.com/global.jpg' };
    const user = { ...userWith([global]), superAdmin: false, privileged: true, currentOrganization: global };
    renderLayout(user, user);
    expect(screen.getByText('平台总控')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '平台总控' })).toHaveAttribute('src', 'https://example.com/global.jpg');
  });

  it('refreshes the organization list from the dropdown menu', async () => {
    const { notify } = renderLayout(
      userWith([acme, beta]),
      userWith([acme, gamma]),
    );

    await userEvent.click(screen.getByRole('button', { name: '切换组织' }));
    expect(await screen.findByText('Beta')).toBeInTheDocument();
    expect(screen.queryByText('Gamma')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '刷新组织列表' }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('组织列表已刷新。'));
    expect(await screen.findByText('Gamma')).toBeInTheDocument();
    expect(screen.queryByText('Beta')).not.toBeInTheDocument();
  });
});
