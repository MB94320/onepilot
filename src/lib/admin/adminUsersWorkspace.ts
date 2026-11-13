export const adminUsersWorkspaceDefaults = {admin_user: ''};
export const adminInvitationsWorkspaceDefaults = {admin_invitation: ''};
export const adminAuditWorkspaceDefaults = {admin_audit: ''};
const userIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function adminUserSelection<Row extends {id: string}>(rows: readonly Row[], values: readonly string[]) {
  const id = values.length === 1 && userIdPattern.test(values[0]) ? values[0].toLowerCase() : null;
  return id ? rows.find(row => row.id === id) ?? null : null;
}

// Detail URLs resolve a UUID against the already authorized, current server page.
export const adminInvitationSelection = adminUserSelection;
export const adminAuditSelection = adminUserSelection;

export function adminServerPage(value: string | string[] | undefined) {
  const page = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : 0;
  return Number.isSafeInteger(page) ? page : 0;
}

export function adminServerPageHref(path: string, search: Pick<URLSearchParams, 'toString'>, page: number) {
  const query = new URLSearchParams(search.toString());
  query.delete('admin_user');
  query.delete('admin_invitation');
  query.delete('admin_audit');
  if (page > 0) query.set('page', String(page));
  else query.delete('page');
  const suffix = query.toString();
  return path + (suffix ? '?' + suffix : '');
}
