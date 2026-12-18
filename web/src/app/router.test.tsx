import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import type { AuthContextValue } from '../auth/auth-context';
import { FeedbackContext } from '../components/feedback';
import type { MeResp } from '../lib/api-types';
import { defaultPreferences, PreferencesContext } from '../theme/preferences';
import { buildRouteObjects } from './router';
import { consoleRoutes, publicRoutes } from './routes';
import type { ConsoleRoute, PublicRoute } from './routes';

const signedInUser: MeResp = {
  id: 1,
  username: 'admin',
  alias: '管理员',
  profile: null,
  avatar: null,
  email: null,
  isDefaultPassword: false,
  superAdmin: true,
  privileged: true,
  currentOrganization: { id: 1, code: 'global', name: '全局域', logo: null, status: 'ENABLED' },
  organizations: [{ id: 1, code: 'global', name: '全局域', logo: null, status: 'ENABLED' }],
  permissions: ['organization:query', 'permission:query', 'role:query', 'user:query', 'login-log:query'],
};

function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: 'authenticated',
    user: signedInUser,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(async () => false),
    reloadUser: vi.fn(async () => signedInUser),
    updateProfile: vi.fn(async () => signedInUser),
    changePassword: vi.fn(),
    switchOrganization: vi.fn(async () => signedInUser),
    ...overrides,
  };
}

function stubRoutes(routes: readonly ConsoleRoute[]): ConsoleRoute[] {
  return routes.map((route) => ({
    ...route,
    load: async () => ({
      default: function StubPage() {
        return <div data-testid={`page-${route.path}`}>{route.label}页面内容</div>;
      },
    }),
  }));
}

function renderWithRoutes({
  consoleList,
  publicList = publicRoutes,
  initialEntries = ['/'],
  auth = makeAuth(),
}: {
  consoleList: readonly ConsoleRoute[];
  publicList?: readonly PublicRoute[];
  initialEntries?: string[];
  auth?: AuthContextValue;
}) {
  const memoryRouter = createMemoryRouter(buildRouteObjects(consoleList, publicList), {
    initialEntries,
  });

  return render(
    <AuthContext.Provider value={auth}>
      <PreferencesContext.Provider value={{ preferences: defaultPreferences, updatePreferences: vi.fn() }}>
        <FeedbackContext.Provider value={vi.fn()}>
          <RouterProvider router={memoryRouter} />
        </FeedbackContext.Provider>
      </PreferencesContext.Provider>
    </AuthContext.Provider>,
  );
}

describe('feature-independent routing fallbacks', () => {
  it('redirects `/` to the first accessible console route when the root monitor feature is removed', async () => {
    const withoutMonitor = stubRoutes(consoleRoutes.filter((route) => route.path !== '/'));
    renderWithRoutes({ consoleList: withoutMonitor, initialEntries: ['/'] });

    expect(await screen.findByTestId('page-/profile')).toHaveTextContent('个人资料页面内容');
    expect(screen.queryByRole('link', { name: '仪表盘' })).not.toBeInTheDocument();
  });

  it('renders a console fallback at `/` when no console routes are accessible', async () => {
    renderWithRoutes({ consoleList: [], initialEntries: ['/'] });

    expect(await screen.findByText('控制台已就绪')).toBeInTheDocument();
  });

  it('renders an unauthenticated fallback instead of a 404 loop when the auth feature routes are removed', async () => {
    const refreshSession = vi.fn(async () => false);
    const consoleList = stubRoutes(consoleRoutes);
    renderWithRoutes({
      consoleList,
      publicList: [],
      initialEntries: ['/'],
      auth: makeAuth({ status: 'anonymous', user: null, refreshSession }),
    });

    expect(await screen.findByText('当前未登录')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '重新检测会话' }));
    await waitFor(() => expect(refreshSession).toHaveBeenCalledTimes(1));
  });

  it('omits dropdown shortcuts for removed profile, appearance and organization features', async () => {
    const trimmed = stubRoutes(
      consoleRoutes.filter(
        (route) => !['/profile', '/appearance', '/organization', '/organizations'].includes(route.path),
      ),
    );
    renderWithRoutes({ consoleList: trimmed, initialEntries: ['/'] });

    expect(await screen.findByTestId('page-/')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '切换组织' }));
    expect(screen.queryByRole('menuitem', { name: '组织信息' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: '组织管理' })).not.toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: '打开账号菜单' }));
    expect(screen.queryByRole('menuitem', { name: '个人资料' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: '外观' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '退出登录' })).toBeInTheDocument();
  });
});
