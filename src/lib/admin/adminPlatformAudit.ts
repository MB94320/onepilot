import { adminAuditSelection } from "./adminUsersWorkspace.ts";

const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validUuid = (value: unknown) => value === null || typeof value === "string" && uuidPattern.test(value);
const results = new Set(["allow","deny","success","failure"]);

export type AdminPlatformAuditRow = {
 id:string;
 actor_user_id:string|null;
 organization_id:string|null;
 action_key:string;
 target_type:string;
 target_id:string|null;
 result:string;
 occurred_at:string;
 authority_source:string|null;
 reason?:string;
 before_name?:string;
 after_name?:string;
};

export function parseAdminPlatformAuditPage(payload:unknown,offset:number,limit:number) {
 if(!payload||typeof payload!=="object")return null;
 const data=payload as {scope?:unknown;offset?:unknown;limit?:unknown;total?:unknown;rows?:unknown};
 if(data.scope!=="platform"||data.offset!==offset||data.limit!==limit||
   typeof data.total!=="number"||!Number.isSafeInteger(data.total)||data.total<0||!Array.isArray(data.rows)||
   data.rows.length!==Math.min(limit,Math.max(0,data.total-offset)))return null;
 const ids=new Set<string>();
 const rows:AdminPlatformAuditRow[]=[];
 for(const raw of data.rows){
  if(!raw||typeof raw!=="object")return null;
  const row=raw as AdminPlatformAuditRow;
  if(typeof row.id!=="string"||!adminAuditSelection([row],[row.id])||ids.has(row.id)||
    !validUuid(row.actor_user_id)||!validUuid(row.organization_id)||!validUuid(row.target_id)||
    typeof row.action_key!=="string"||!/^admin\.[a-z_]+(?:\.[a-z_]+)*$/.test(row.action_key)||
    typeof row.target_type!=="string"||!row.target_type||
    !results.has(row.result)||typeof row.occurred_at!=="string"||!Number.isFinite(Date.parse(row.occurred_at)))return null;
  ids.add(row.id);
  const {id,actor_user_id,organization_id,action_key,target_type,target_id,result,occurred_at}=row;
  const authority_source=["platform_superadmin","tenant_owner","tenant_admin"].includes(row.authority_source??"")?row.authority_source:null;
  const governedOrganization=Boolean(actor_user_id&&organization_id&&target_id===organization_id&&
    target_type==="organization"&&result==="allow"&&authority_source==="platform_superadmin");
  const isOrganizationWrite=action_key==="admin.rename_organization"||action_key==="admin.create_organization";
  const reason=isOrganizationWrite&&governedOrganization&&typeof row.reason==="string"?row.reason:"";
  const projection={id,actor_user_id,organization_id,action_key,target_type,target_id,result,occurred_at,authority_source,
    ...(Array.from(reason).length<=500&&Array.from(reason.trim()).length>=12?{reason}:{})};
  if(action_key==="admin.rename_organization"){
   const {before_name,after_name}=row;
   if(!governedOrganization||typeof before_name!=="string"||
     typeof after_name!=="string"||before_name.length<3||before_name.length>120||
     after_name.length<3||after_name.length>120||before_name===after_name)return null;
   rows.push({...projection,before_name,after_name});
  }else rows.push(projection);
 }
 return {rows,total:data.total};
}
