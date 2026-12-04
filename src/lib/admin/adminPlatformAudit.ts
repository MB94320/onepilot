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
 before_owner?:string;
 after_owner?:string;
 before_role?:"member"|"admin";
 after_role?:"member"|"admin";
  draft_code?:string;
  before_description?:string|null;
  after_description?:string|null;
  before_status?:"draft";
  after_status?:"draft"|"archived";
  retention_category?:string;
  before_basis?:string;
  after_basis?:string;
  before_months?:number;
  after_months?:number;
};

const planDraftActions=new Set(["admin.create_plan_draft","admin.update_plan_draft","admin.archive_plan_draft"]);
const retentionDraftActions=new Set(["admin.create_retention_draft","admin.update_retention_draft","admin.archive_retention_draft"]);
const boundedName=(value:unknown):value is string=>typeof value==="string"&&Array.from(value).length>=2&&Array.from(value).length<=120;
const boundedDescription=(value:unknown):value is string|null=>value===null||typeof value==="string"&&Array.from(value).length<=500;
const retentionBasis=(value:unknown):value is string=>typeof value==="string"&&Array.from(value).length>=2&&Array.from(value).length<=240;
const retentionMonths=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=1&&value<=1200;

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
  const row=raw as Omit<AdminPlatformAuditRow,"before_name"|"before_status"|"before_basis"|"before_months">&
   {before_name?:unknown;before_status?:unknown;before_basis?:unknown;before_months?:unknown};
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
  const isOwnershipTransfer=action_key==="admin.transfer_company_owner";
  const {before_role,after_role}=row;
  const governedAdministratorChange=action_key==="admin.set_membership_role"&&target_type==="membership"&&result==="success"&&
   authority_source==="platform_superadmin"&&Boolean(organization_id&&actor_user_id&&target_id&&target_id!==actor_user_id)&&
   (before_role==="member"&&after_role==="admin"||before_role==="admin"&&after_role==="member");
  const isOrganizationWrite=action_key==="admin.rename_organization"||action_key==="admin.create_organization"||isOwnershipTransfer;
  const isPlanDraftWrite=planDraftActions.has(action_key);
  const isRetentionDraftWrite=retentionDraftActions.has(action_key);
  const governedDraft=Boolean((isPlanDraftWrite||isRetentionDraftWrite)&&actor_user_id&&organization_id===null&&target_id&&
   target_type==="platform"&&result==="allow"&&authority_source==="platform_superadmin");
  const reason=((isOrganizationWrite&&governedOrganization)||governedDraft||governedAdministratorChange)&&typeof row.reason==="string"&&
   (!governedAdministratorChange||!/[\u0000-\u001f\u007f]/u.test(row.reason))?row.reason:"";
  const projection={id,actor_user_id,organization_id,action_key,target_type,target_id,result,occurred_at,authority_source,
    ...(Array.from(reason).length<=500&&Array.from(reason.trim()).length>=12?{reason}:{})};
  if(isPlanDraftWrite){
   const {draft_code,before_name,after_name,before_description,after_description,before_status,after_status}=row;
   if(!governedDraft||typeof draft_code!=="string"||draft_code.length>64||!/^qa-draft-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft_code)||
      !boundedName(after_name)||!boundedDescription(after_description)||after_status!==(action_key==="admin.archive_plan_draft"?"archived":"draft"))return null;
   if(action_key==="admin.create_plan_draft"){
    if(before_name!==null||before_description!==null||before_status!==null)return null;
    rows.push({...projection,draft_code,after_name,after_description,after_status});
   }else{
    if(!boundedName(before_name)||!boundedDescription(before_description)||before_status!=="draft")return null;
    rows.push({...projection,draft_code,before_name,after_name,before_description,after_description,before_status,after_status});
   }
  }else if(isRetentionDraftWrite){
   const {retention_category,before_basis,after_basis,before_months,after_months,before_status,after_status}=row;
   if(!governedDraft||typeof retention_category!=="string"||retention_category.length>120||!/^qa-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(retention_category)||
      !retentionBasis(after_basis)||!retentionMonths(after_months)||after_status!==(action_key==="admin.archive_retention_draft"?"archived":"draft"))return null;
   if(action_key==="admin.create_retention_draft"){
    if(before_basis!==null||before_months!==null||before_status!==null)return null;
    rows.push({...projection,retention_category,after_basis,after_months,after_status});
   }else{
    if(!retentionBasis(before_basis)||!retentionMonths(before_months)||before_status!=="draft")return null;
    rows.push({...projection,retention_category,before_basis,after_basis,before_months,after_months,before_status,after_status});
   }
  }else if(governedAdministratorChange&&"reason" in projection){
   rows.push({...projection,before_role,after_role});
  }else if(isOwnershipTransfer){
   const {before_owner,after_owner}=row;
   if(!governedOrganization||typeof before_owner!=="string"||!uuidPattern.test(before_owner)||
      typeof after_owner!=="string"||!uuidPattern.test(after_owner)||before_owner===after_owner||
      before_owner===actor_user_id||after_owner===actor_user_id||!("reason" in projection))return null;
   rows.push({...projection,before_owner,after_owner});
  }else if(action_key==="admin.rename_organization"){
   const {before_name,after_name}=row;
   if(!governedOrganization||typeof before_name!=="string"||
     typeof after_name!=="string"||before_name.length<3||before_name.length>120||
     after_name.length<3||after_name.length>120||before_name===after_name)return null;
   rows.push({...projection,before_name,after_name});
  }else rows.push(projection);
 }
 return {rows,total:data.total};
}
