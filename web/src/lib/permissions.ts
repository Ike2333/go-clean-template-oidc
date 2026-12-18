/**
 * Permission codes used by API endpoints and by the frontend route guard.
 * Keep active grants in sync with the REST management route catalog.
 */
export const PERMISSIONS = {
  oidcClientQuery: 'oidc-client:query',
  oidcClientAdd: 'oidc-client:add',
  oidcClientModify: 'oidc-client:modify',
  oidcClientRemove: 'oidc-client:remove',
  userQuery: 'user:query',
  userAdd: 'user:add',
  userModify: 'user:modify',
  userRemove: 'user:remove',
  roleQuery: 'role:query',
  roleAdd: 'role:add',
  roleModify: 'role:modify',
  roleRemove: 'role:remove',
  organizationQuery: 'organization:query',
  organizationAdd: 'organization:add',
  organizationModify: 'organization:modify',
  organizationRemove: 'organization:remove',
  permissionQuery: 'permission:query',
  loginLogQuery: 'login-log:query',
  loginLogRemove: 'login-log:remove',
  monitorHistory: 'monitor:visitor-history',
  monitorQuery: 'monitor:query',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** True when the user's effective permission set contains the requested code. */
export function can(user: { permissions?: string[]; privileged?: boolean; superAdmin?: boolean } | null | undefined, code: string): boolean {
  return user?.permissions?.includes(code) ?? false;
}
