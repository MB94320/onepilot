export type DelegatedAuditCapability = {canRead:boolean;canManage:boolean};
export const noDelegatedAudit: DelegatedAuditCapability = {canRead:false,canManage:false};

export function parseDelegatedAuditCapability(value:unknown,tenantId:string):DelegatedAuditCapability {
  if (!value || typeof value!=="object" || !("organization_id" in value) || value.organization_id!==tenantId
    || !("can_read" in value) || typeof value.can_read!=="boolean"
    || !("can_manage" in value) || typeof value.can_manage!=="boolean") return noDelegatedAudit;
  return {canRead:value.can_read,canManage:value.can_manage};
}

export type DelegatedAuditRow = {id:string;action_key:string;result:string;occurred_at:string};

export function parseDelegatedAuditPage(value:unknown,tenantId:string,offset:number) {
  if (!value || typeof value!=="object" || !("organization_id" in value) || value.organization_id!==tenantId
    || !("offset" in value) || value.offset!==offset || !("limit" in value) || value.limit!==50
    || !("total" in value) || typeof value.total!=="number" || !Number.isSafeInteger(value.total) || value.total<0
    || !("rows" in value) || !Array.isArray(value.rows) || value.rows.length>50) return null;
  const rows:DelegatedAuditRow[]=[];
  for(const row of value.rows as unknown[]) {
    if(!row || typeof row!=="object" || !("id" in row)
      || (typeof row.id!=="string" && !(typeof row.id==="number"&&Number.isSafeInteger(row.id)))
      || !("action_key" in row) || typeof row.action_key!=="string"
      || !("result" in row) || typeof row.result!=="string"
      || !("occurred_at" in row) || typeof row.occurred_at!=="string") return null;
    rows.push({id:String(row.id),action_key:row.action_key,result:row.result,occurred_at:row.occurred_at});
  }
  return {rows,total:value.total,offset};
}
