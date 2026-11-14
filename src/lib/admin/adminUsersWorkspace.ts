export const adminUserGrantStates = ['current','scheduled','expired','revoked','invalid'] as const;
export const adminUserDetailFilters = {admin_user_org:'',admin_user_rule:'',admin_user_rule_state:''};
export const adminUsersWorkspaceDefaults = {admin_user: '',...adminUserDetailFilters};
export const adminInvitationsWorkspaceDefaults = {admin_invitation: ''};
export const adminAuditWorkspaceDefaults = {admin_audit: ''};
const userIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function adminUserSelection<Row extends {id: string}>(rows: readonly Row[], values: readonly string[]) {
  const id = values.length === 1 && userIdPattern.test(values[0]) ? values[0].toLowerCase() : null;
  return id ? rows.find(row => row.id === id) ?? null : null;
}

export function adminUserDetailFilterSelection(
  search:Pick<URLSearchParams,'getAll'>,
  organizations:ReadonlySet<string>,
){
  const orgValues=search.getAll('admin_user_org'),ruleValues=search.getAll('admin_user_rule');
  const stateValues=search.getAll('admin_user_rule_state');
  const organization=orgValues.length===1&&userIdPattern.test(orgValues[0])
    &&organizations.has(orgValues[0].toLowerCase())?orgValues[0].toLowerCase():null;
  const effect=ruleValues.length===1&&(ruleValues[0]==='allow'||ruleValues[0]==='deny')?ruleValues[0]:null;
  const grantState=stateValues.length===1?adminUserGrantStates.find(state=>state===stateValues[0])??null:null;
  return {
    organization,effect,grantState,
    invalid:Boolean((orgValues.length&&!organization)||(ruleValues.length&&!effect)||(stateValues.length&&!grantState)),
  };
}

// Invitation details use the same UUID contract as user details.
export const adminInvitationSelection = adminUserSelection;

const auditDecimalIdPattern = /^[1-9][0-9]{0,18}$/;
const maxAuditDecimalId = '9223372036854775807';

/** Canonical audit events have bigint identities. Keep the exact decimal text. */
export function adminAuditSelection<Row extends {id: string}>(rows: readonly Row[], values: readonly string[]) {
  if (values.length !== 1) return null;
  const [id] = values;
  if (userIdPattern.test(id)) return adminUserSelection(rows, values);
  if (!auditDecimalIdPattern.test(id) || (id.length === maxAuditDecimalId.length && id > maxAuditDecimalId)) return null;
  return rows.find(row => row.id === id) ?? null;
}

export function adminServerPage(value: string | string[] | undefined) {
  const page = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : 0;
  return Number.isSafeInteger(page) ? page : 0;
}

export function adminServerPageHref(path: string, search: Pick<URLSearchParams, 'toString'>, page: number) {
  const query = new URLSearchParams(search.toString());
  query.delete('admin_user');
  query.delete('admin_user_org');
  query.delete('admin_user_rule');
  query.delete('admin_user_rule_state');
  query.delete('admin_invitation');
  query.delete('admin_audit');
  query.delete('admin_session');
  if (page > 0) query.set('page', String(page));
  else query.delete('page');
  const suffix = query.toString();
  return path + (suffix ? '?' + suffix : '');
}
