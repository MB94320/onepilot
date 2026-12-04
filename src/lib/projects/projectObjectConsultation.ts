export type ProjectObjectScope="portfolio"|"lot";
type ProjectObjectStatus="active"|"planned"|"on_hold"|"completed";
export type ProjectObjectSummary={
 organizationId:string;id:string;scope:ProjectObjectScope;code:string;name:string;status:ProjectObjectStatus;
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const isProjectObjectScope=(scope:unknown):scope is ProjectObjectScope=>scope==="portfolio"||scope==="lot";

function projectObjectId(value:unknown){
 return typeof value==="string"&&uuid.test(value)?value.toLowerCase():null;
}

export function projectObjectConsultationHref(tenant:string,scope:unknown,value:unknown){
 const id=projectObjectId(value);
 return isProjectObjectScope(scope)&&id?`/${encodeURIComponent(tenant)}/projects-consultation/${scope}/${id}`:null;
}

export function projectObjectDelegationId(input:string,tenant:string,scope:ProjectObjectScope){
 const value=input.trim();
 const id=projectObjectId(value);
 if(id)return id;
 try{
  const url=new URL(value,"https://p6one.invalid");
  if(url.protocol!=="http:"&&url.protocol!=="https:")return null;
  const [reference,route,kind,object,...rest]=url.pathname.split("/").slice(1).map(decodeURIComponent);
  return reference===tenant&&route==="projects-consultation"&&kind===scope&&!rest.length?projectObjectId(object):null;
 }catch{return null;}
}

export function readProjectObjectSummary(value:unknown,organizationId:string,scope:ProjectObjectScope,id:string):ProjectObjectSummary|null{
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==6)return null;
 const {organizationId:tenant,id:objectId,scope:objectScope,code,name,status}=value as Record<string,unknown>;
 if(tenant!==organizationId||objectId!==id||objectScope!==scope
   ||typeof code!=="string"||!code.trim()||code.length>150||typeof name!=="string"||!name.trim()||name.length>500
   ||!(status==="active"||scope==="lot"&&(status==="planned"||status==="on_hold"||status==="completed")))return null;
 return {organizationId,id,scope,code,name,status};
}

export async function fetchProjectObjectSummary(
 rpc:(args:{p_tenant:string;p_scope:ProjectObjectScope;p_object:string})=>PromiseLike<{data:unknown;error:{code:string}|null}>,
 organizationId:string,scope:unknown,object:unknown,
){
 const id=projectObjectId(object);
 if(!projectObjectId(organizationId)||!id||!isProjectObjectScope(scope))return {status:400,data:null} as const;
 const reply=await Promise.resolve().then(()=>rpc({p_tenant:organizationId,p_scope:scope,p_object:id})).catch(()=>null);
 if(!reply)return {status:503,data:null} as const;
 if(reply.error)return {status:reply.error.code==="42501"?403:503,data:null} as const;
 const data=readProjectObjectSummary(reply.data,organizationId,scope,id);
 return data?{status:200,data} as const:{status:503,data:null} as const;
}
