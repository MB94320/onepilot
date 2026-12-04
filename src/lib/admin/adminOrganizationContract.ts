export const organizationContractId=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const organizationLicenceContextKey="admin_licence_org";
export type OrganizationLicenceContext={state:"all"}|{state:"invalid"}|{state:"target";id:string};

export function organizationLicenceContext(values:readonly string[]):OrganizationLicenceContext{
 if(values.length===0)return {state:"all"};
 if(values.length!==1||!organizationContractId.test(values[0]))return {state:"invalid"};
 return {state:"target",id:values[0].toLowerCase()};
}

export function organizationLicenceTargets<T extends {id:string}>(verified:readonly T[],context:OrganizationLicenceContext):readonly T[]{
 if(context.state==="all")return verified;
 return context.state==="target"?verified.filter(row=>row.id===context.id):[];
}
export const organizationContractStates=["trialing","active","past_due","suspended","cancel_at_period_end","cancelled","expired"] as const;
export type OrganizationContractStatus=(typeof organizationContractStates)[number];
export type OrganizationContract=Readonly<{
 status:OrganizationContractStatus;
 cycle:"monthly"|"annual"|"manual"|null;
 start:string|null;
 renewal:string|null;
 end:string|null;
 ending:boolean;
 plan:{name:string;version:number}|null;
}>;
export type OrganizationContractProjection={state:"empty"}|{state:"available";contract:OrganizationContract};
export type OrganizationContractRead=OrganizationContractProjection & {organization_id:string;can_manage_licence?:boolean};

export function organizationContractLicenceHref(source:OrganizationContractRead|null,organization:string,registerHref:string){
 if(source?.organization_id!==organization||source.can_manage_licence!==true)return null;
 return `${registerHref}?${new URLSearchParams({[organizationLicenceContextKey]:organization})}`;
}

function record(raw:unknown){
 return raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:null;
}
function date(value:unknown){
 return typeof value==="string"&&Number.isFinite(Date.parse(value))?value:null;
}

export function projectOrganizationContract(raw:unknown,organizationId:string):OrganizationContractProjection|null{
 if(!Array.isArray(raw)||raw.length>1)return null;
 if(raw.length===0)return {state:"empty"};
 const row=record(raw[0]);
 if(!row||row.organization_id!==organizationId||row.is_current!==true||
    typeof row.id!=="string"||!organizationContractId.test(row.id)||
    !organizationContractStates.includes(row.status as OrganizationContractStatus)||
    typeof row.cancel_at_period_end!=="boolean")return null;
 const version=record(row.platform_plan_versions);
 const plan=record(version?.platform_plans);
 const linked=version?.id===row.plan_version_id&&typeof version?.version==="number"&&
  Number.isInteger(version.version)&&typeof plan?.name==="string"&&plan.name.trim();
 const cycle=row.billing_cycle==="monthly"||row.billing_cycle==="annual"||row.billing_cycle==="manual"?row.billing_cycle:null;
 return {state:"available",contract:{
  status:row.status as OrganizationContractStatus,cycle,start:date(row.starts_at),renewal:date(row.renews_at),
  end:date(row.ends_at),ending:row.cancel_at_period_end,
  plan:linked?{name:String(plan?.name).trim(),version:Number(version?.version)}:null,
 }};
}
