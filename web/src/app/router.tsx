import { useTranslation } from '../i18n';
import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { Box, Skeleton, Stack } from '@mui/material';
import { useAuth } from '../auth/auth-context';
import { EmptyState } from '../components/empty-state';
import { AppLayout } from './app-layout';
import { ErrorPage } from './error-page';
import { PageLoading as PublicPageLoading } from './page-loading';
import { getVisibleNavigation, toNavItem } from './navigation';
import type { NavItem } from './navigation';
import { PermissionRoute } from './permission-route';
import { ProtectedRoute } from './protected-route';
import { consoleRoutes, publicRoutes } from './routes';
import type { ConsoleRoute, PublicRoute } from './routes';

function PageLoading() {
  const t = useTranslation();
  return (
    <Stack aria-label={t('正在加载页面')} role='status' sx={{ gap: 3 }}>
      <Skeleton width='40%' height={55} />
      <Skeleton width='60%' />
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2 }}>
        <Skeleton variant='rounded' height={170} />
        <Skeleton variant='rounded' height={170} />
      </Box>
      <Skeleton variant='rounded' height={300} />
    </Stack>
  );
}

const page = (node: ReactNode) => <Suspense fallback={<PageLoading />}>{node}</Suspense>;
const guarded = (permission: string | readonly string[], node: ReactNode) => (
  <PermissionRoute permission={permission}>{node}</PermissionRoute>
);

function ConsoleHomeFallback({ routes }: { routes: readonly NavItem[] }) {
  const t = useTranslation();
  const { user } = useAuth();
  const first = getVisibleNavigation(user, routes).find((item) => item.path !== '/');
  if (first) return <Navigate to={first.path} replace />;
  return (
    <EmptyState
      title={t('控制台已就绪')}
      description={t('当前账号暂无可访问的功能页面。如需开通权限，请联系管理员分配角色。')}
    />
  );
}

export function buildRouteObjects(
  consoleList: readonly ConsoleRoute[] = consoleRoutes,
  publicList: readonly PublicRoute[] = publicRoutes,
): RouteObject[] {
  const navItems: NavItem[] = consoleList.map(toNavItem);
  const loginPath = publicList.some((route) => route.path === '/login') ? '/login' : null;
  const hasRootRoute = consoleList.some((route) => route.path === '/');

  const consoleChildren: RouteObject[] = consoleList.map((route) => {
    const Component = lazy(route.load);
    const content = route.permission ? guarded(route.permission, <Component />) : <Component />;
    return { path: route.path, element: page(content) };
  });

  if (!hasRootRoute) {
    consoleChildren.unshift({
      path: '/',
      element: <ConsoleHomeFallback routes={navItems} />,
    });
  }

  const aliasRoutes: RouteObject[] = [
    ...consoleList.flatMap((route) =>
      (route.aliases ?? []).map((alias) => ({
        path: alias,
        element: <Navigate to={route.path} replace />,
      })),
    ),
    ...publicList.flatMap((route) =>
      (route.aliases ?? []).map((alias) => ({
        path: alias,
        element: <Navigate to={route.path} replace />,
      })),
    ),
  ];

  const publicEntries: RouteObject[] = publicList.map((route) => {
    const Component = lazy(route.load);
    return {
      path: route.path,
      element: <Suspense fallback={<PublicPageLoading />}><Component /></Suspense>,
      errorElement: <ErrorPage crash />,
    };
  });

  return [
    {
      element: (
        <ProtectedRoute loginPath={loginPath}>
          <AppLayout navItems={navItems} hasLoginRoute={loginPath !== null} />
        </ProtectedRoute>
      ),
      errorElement: <ErrorPage crash />,
      children: consoleChildren,
    },
    ...publicEntries,
    ...aliasRoutes,
    { path: '*', element: <ErrorPage /> },
  ];
}

export const router = createBrowserRouter(buildRouteObjects());
