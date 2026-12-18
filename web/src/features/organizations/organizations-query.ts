import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getOrganizationTree, listOrganizations } from '../../lib/api';
import type { EnableStatus, OrganizationTreeNode } from '../../lib/api-types';

export const organizationKeys = {
  all: ['organizations'] as const,
  list: (query: { keyword?: string; status?: EnableStatus }) =>
    ['organizations', 'list', query] as const,
  tree: ['organizations', 'tree'] as const,
};

export function useOrganizations(
  query: { keyword?: string; status?: EnableStatus } = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: organizationKeys.list(query),
    queryFn: () => listOrganizations(query),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });
}

export function useOrganizationTree(enabled = true) {
  return useQuery({
    queryKey: organizationKeys.tree,
    queryFn: getOrganizationTree,
    enabled,
    staleTime: 30_000,
  });
}

export function findOrganizationBranch(nodes: OrganizationTreeNode[], id: number): OrganizationTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const child = findOrganizationBranch(node.children, id);
    if (child) return child;
  }
}
