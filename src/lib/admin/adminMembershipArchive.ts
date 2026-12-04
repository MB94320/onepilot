export function readMembershipArchive(value: unknown, tenant: string, user: string) {
 if(!value||typeof value!=="object")return null;
 const row=value as Record<string,unknown>;
 if(row.organization_id!==tenant||row.user_id!==user||row.status!=="revoked"||
    typeof row.revoked_at!=="string"||!Number.isFinite(Date.parse(row.revoked_at)))return null;
 const archivedAt=row.archived_at;
 if(archivedAt!==null&&(typeof archivedAt!=="string"||!Number.isFinite(Date.parse(archivedAt))||
    Date.parse(archivedAt)<Date.parse(row.revoked_at)))return null;
 return {revokedAt:row.revoked_at,archivedAt};
}
