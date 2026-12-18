import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listRoles, listUsers } from '../../lib/api';
import type { SysUserQuery } from '../../lib/api-types';

export const userKeys = {
  all: ['users'] as const,
  page: (query: SysUserQuery) => ['users', 'page', query] as const,
};

export function useUsersPage(query: SysUserQuery) {
  return useQuery({
    queryKey: userKeys.page(query),
    queryFn: () => listUsers(query),
    placeholderData: keepPreviousData,
  });
}

/** Compact role list used to pick assignable roles in the user dialog. */
export function useRoleOptions() {
  return useQuery({
    queryKey: ['roles', 'options'] as const,
    queryFn: () => listRoles({ page: 0, size: 500 }),
    staleTime: 60_000,
  });
}
