import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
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
  it('places language controls after search and localizes navigation, titles and search results', async () => {
    const user = userEvent.setup();
    const organization = { ...acme, name: '组织名称' };
    const account = { ...userWith([organization]), currentOrganization: organization };
    renderLayout(account, account);
    const header = within(screen.getByRole('banner'));
    const toggle = header.getByRole('button', { name: '选择语言' });
    expect(header.getByRole('button', { name: '搜索页面' })).toAppearBefore(toggle);
    expect(toggle).toAppearBefore(header.getByRole('button', { name: '切换明暗模式' }));
    await user.click(toggle);
    expect(document.title).toBe('仪表盘 · 这是标题');
    await user.click(screen.getByRole('menuitemradio', { name: 'English' }));
    expect(document.title).toBe('Dashboard · Lorem Ipsum');
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('组织名称')).toBeInTheDocument();
    await user.click(header.getByRole('button', { name: 'Search pages' }));
    await user.type(screen.getByPlaceholderText('Where would you like to go?'), 'profile');
    expect(within(screen.getByRole('dialog')).getByText('Profile')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.title).toBe('Profile · Lorem Ipsum');
  });

  it('renders the platform name as a text-only home link', () => {
    const user = userWith([acme]);
    renderLayout(user, user);
    const home = screen.getByRole('link', { name: '这是标题首页' });
    expect(home).toHaveTextContent('这是标题');
    expect(home.querySelector('svg')).toBeNull();
    expect(document.title).toContain('这是标题');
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
