import type { ApiPermissionResp } from '../lib/api-types';
import type { PermissionCode } from '../lib/permissions';
import { useLanguage } from './index';

const names: Readonly<Record<string, string>> = {
  'task:add': 'Create tasks',
  'task:list': 'List tasks',
  'task:detail': 'View task details',
  'task:modify': 'Edit tasks',
  'task:transition': 'Change task status',
  'task:remove': 'Delete tasks',
  'translation:translate': 'Translate text',
  'translation:history': 'View translation history',
  'oidc-provider:query': 'View OIDC providers',
  'oidc-provider:add': 'Add OIDC providers',
  'oidc-provider:modify': 'Edit OIDC providers',
  'oidc-provider:remove': 'Delete OIDC providers',
  'oidc-client:query': 'View OIDC clients',
  'oidc-client:add': 'Add OIDC clients',
  'oidc-client:modify': 'Edit OIDC clients',
  'oidc-client:remove': 'Delete OIDC clients',
  'user:query': 'View users',
  'user:add': 'Add users',
  'user:modify': 'Edit users',
  'user:remove': 'Delete users',
  'role:query': 'View roles',
  'role:add': 'Add roles',
  'role:modify': 'Edit roles',
  'role:remove': 'Delete roles',
  'organization:query': 'View organizations',
  'organization:add': 'Add organizations',
  'organization:modify': 'Edit organizations',
  'organization:remove': 'Delete organizations',
  'permission:query': 'View API permissions',
  'login-log:query': 'View sign-in logs',
  'login-log:remove': 'Delete sign-in logs',
  'monitor:visitor-history': 'View visitor trends',
  'monitor:query': 'View dashboard',
} satisfies Record<PermissionCode, string>;

function englishPermissions(permissions: ApiPermissionResp[]) {
  return permissions.map((item) =>
    Object.hasOwn(names, item.code) ? { ...item, name: names[item.code] } : item,
  );
}

/** Translate built-in names for display and filtering without modifying cached responses. */
export function usePermissionSelector() {
  const [locale] = useLanguage();
  return locale === 'en-US' ? englishPermissions : undefined;
}
