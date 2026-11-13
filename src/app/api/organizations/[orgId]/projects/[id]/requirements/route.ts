import {NextResponse} from 'next/server';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {businessErrors} from '@/lib/business/command';
import {projectRequirementErrors,validateProjectRequirementRequest} from '@/lib/business/projectRequirements';
const headers={'Cache-Control':'private, no-store'};
type Context={params:Promise<{orgId:string;id:string}>};
async function authorizedContext(context:Context) {
 const {orgId,id}=await context.params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('VALIDATION_ERROR');
 const ctx=await getUiContext(orgId);
 const tenant=ctx?.tenants.find(item=>item.id===orgId||item.slug===orgId);
 if(!ctx||!tenant)throw Error('TENANT_DENIED');
 if(!ctx.allowedModules.includes('projects'))throw Error('ENTITLEMENT_DENIED');
 return {db:await createClient(),tenant,id};
}
function failure(error:unknown) {
 const message=error instanceof Error?error.message:'';
 const errors:Record<string,string>={...businessErrors,...projectRequirementErrors};
 const code=Object.keys(errors).find(key=>message.includes(key));
 return NextResponse.json({error:code??'BACKEND_UNAVAILABLE',message:code?errors[code]:'Registre canonique indisponible. Aucune évaluation n’a été confirmée.'},{status:code&&['TENANT_DENIED','ROLE_DENIED','GRANT_DENIED','ENTITLEMENT_DENIED'].includes(code)?403:code?400:503,headers});
}
export async function GET(_request:Request,context:Context) {
 try {const {db,tenant,id}=await authorizedContext(context);const result=await db.rpc('p6_project_requirement_detail' as never,{p_tenant:tenant.id,p_project:id} as never);if(result.error)throw Error(result.error.message);return NextResponse.json(result.data,{headers});}catch(error){return failure(error);}
}
export async function POST(request:Request,context:Context) {
 try {
  if(!sameOriginBusinessRequest(request))return NextResponse.json({error:'FORBIDDEN',message:'Origine non autorisée.'},{status:403,headers});
  if(Number(request.headers.get('content-length')??0)>30000)throw Error('VALIDATION_ERROR');
  const command=validateProjectRequirementRequest(await request.json());
  const {db,tenant,id}=await authorizedContext(context);
  const result=await db.rpc('p6_project_requirement_command' as never,{p_tenant:tenant.id,p_project:id,p_request:command.requestId,p_payload:command.payload,p_reason:command.reason} as never);
  if(result.error)throw Error(result.error.message);
  return NextResponse.json({ok:true,result:result.data},{headers});
 }catch(error){return failure(error);}
}
