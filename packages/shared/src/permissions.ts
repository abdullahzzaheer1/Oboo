/**
 * Permissions are dot-separated strings such as `crm.read`, `sales.write`, `settings.manage`.
 * A role grants a list of patterns:
 *   '*'          everything
 *   'crm.*'      every permission of one area
 *   '*.read'     one action across all areas
 *   'crm.read'   exact match
 */
export function hasPermission(grants: readonly string[], required: string): boolean {
  const [area, action] = required.split('.');
  return grants.some((grant) => {
    if (grant === '*' || grant === required) return true;
    const [gArea, gAction] = grant.split('.');
    return (gArea === '*' && gAction === action) || (gAction === '*' && gArea === area);
  });
}

export type SystemRoleKey = 'owner' | 'admin' | 'manager' | 'user' | 'viewer';

export const SYSTEM_ROLES: Record<
  SystemRoleKey,
  { name: string; description: string; permissions: string[] }
> = {
  owner: {
    name: 'Owner',
    description: 'Full access, including billing and company deletion.',
    permissions: ['*'],
  },
  admin: {
    name: 'Administrator',
    description: 'Full access to apps, settings and users.',
    permissions: ['*'],
  },
  manager: {
    name: 'Manager',
    description: 'Read and write every installed app. No company settings.',
    permissions: ['*.read', '*.write'],
  },
  user: {
    name: 'User',
    description: 'Day-to-day work. Can read everything, but cannot post accounting entries.',
    permissions: [
      '*.read',
      'contacts.write',
      'products.write',
      'crm.write',
      'sales.write',
      'inventory.write',
      'purchase.write',
      'website.write',
      'projects.write',
      'helpdesk.write',
      'manufacturing.write',
      'pos.write',
    ],
  },
  viewer: {
    name: 'Viewer',
    description: 'Read-only access to installed apps.',
    permissions: ['*.read'],
  },
};

export const ASSIGNABLE_ROLES = ['admin', 'manager', 'user', 'viewer'] as const;
