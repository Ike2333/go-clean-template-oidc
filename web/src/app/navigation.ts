import { consoleRoutes, publicRoutes } from './routes';
import type { ConsoleRoute, PublicRoute } from './routes';
import { can } from '../lib/permissions';
import type { MeResp } from '../lib/api-types';

export type NavItem = Omit<ConsoleRoute, 'load' | 'aliases'>;

export function toNavItem(route: ConsoleRoute): NavItem {
  return {
    path: route.path,
    label: route.label,
    icon: route.icon,
    section: route.section,
    description: route.description,
    permission: route.permission,
  };
}

/** Derived from registered console routes so sidebar, page search and titles stay in sync. */
export const navigation: NavItem[] = consoleRoutes.map(toNavItem);

export function getVisibleNavigation(
  user: Pick<MeResp, 'permissions'> | null | undefined,
  items: readonly NavItem[] = navigation,
): NavItem[] {
  return items.filter((item) => !item.permission || can(user, item.permission));
}

export function findNavItem(pathname: string, items: readonly NavItem[] = navigation): NavItem | undefined {
  return (
    items.find((item) => item.path === pathname) ??
    items.find((item) => item.path !== '/' && (pathname === item.path || pathname.startsWith(`${item.path}/`)))
  );
}

export function hasConsoleRoute(path: string, routes: readonly Pick<ConsoleRoute, 'path'>[] = consoleRoutes): boolean {
  return routes.some((route) => route.path === path);
}

export function hasPublicRoute(path: string, routes: readonly Pick<PublicRoute, 'path'>[] = publicRoutes): boolean {
  return routes.some((route) => route.path === path);
}
