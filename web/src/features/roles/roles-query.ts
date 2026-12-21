import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getRole, listRolePermissionOptions, listRoles } from '../../lib/api';
import type { ApiPermissionResp, RoleQuery } from '../../lib/api-types';
import { useAuth } from '../../auth/auth-context';
import { usePermissionSelector } from '../../i18n/permissions';

export const roleKeys = {
  all: ['roles'] as const,
  page: (query: RoleQuery) => ['roles', 'page', query] as const,
  detail: (id: number) => ['roles', 'detail', id] as const,
};

/** Paginated role list; the payload contains no permission data. */
export function useRolesPage(query: RoleQuery) {
  return useQuery({
    queryKey: roleKeys.page(query),
    queryFn: () => listRoles(query),
    placeholderData: keepPreviousData,
  });
}

/** Role detail with permissionIds, fetched only when the editor needs it. */
export function useRoleDetail(id: number | null) {
  return useQuery({
    queryKey: roleKeys.detail(id ?? 0),
    queryFn: () => getRole(id as number),
    enabled: id !== null,
    staleTime: 15_000,
  });
}

/** Assignable permission options plus an id lookup table for the role editor. */
export function usePermissionIndex() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['role-permission-options', user?.id, user?.currentOrganization?.id, user?.privileged],
    queryFn: listRolePermissionOptions,
    select: usePermissionSelector(),
  });
  const byId = useMemo(() => {
    const index = new Map<number, ApiPermissionResp>();
    for (const permission of query.data ?? []) index.set(permission.id, permission);
    return index;
  }, [query.data]);

  return { ...query, byId };
}
