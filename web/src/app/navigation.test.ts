import { describe, expect, it } from 'vitest';
import { navigation } from './navigation';
import { can, PERMISSIONS } from '../lib/permissions';

function visiblePaths(permissions: string[]) {
  const user = { permissions };
  return navigation
    .filter((item) => !item.permission || can(user, item.permission))
    .map((item) => item.path);
}

describe('navigation permission visibility', () => {
  it('hides every management route when the user has no read permissions', () => {
    const paths = visiblePaths([]);
    expect(paths).toContain('/');
    expect(paths).toContain('/profile');
    expect(paths).toContain('/organization');
    expect(paths).not.toContain('/users');
    expect(paths).not.toContain('/roles');
    expect(paths).not.toContain('/permissions');
    expect(paths).not.toContain('/monitor');
    expect(paths).not.toContain('/login-logs');
  });

  it('only shows routes whose shared read permission is granted', () => {
    const paths = visiblePaths([PERMISSIONS.userQuery, PERMISSIONS.monitorQuery]);
    expect(paths).toContain('/users');
    expect(paths).toContain('/');
    expect(paths).not.toContain('/roles');
    expect(paths).not.toContain('/permissions');
    expect(paths).not.toContain('/login-logs');
  });
});
