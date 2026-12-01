import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {createClient} from '@/lib/supabase/server';
import {sameOriginBusinessRequest} from '@/lib/business/requestSecurity';
import {pulseBoundedJson} from '@/lib/server/pulseProjectAnalysis';
import {readPulseHistoryCommand} from '@/lib/business/pulsePromptHistory';

const headers={'Cache-Control':'private, no-store', Vary:'Cookie'};
const reply=(status:number,body:unknown)=>NextResponse.json(body,{status,headers});
const fail=(status:number,code:string)=>reply(status,{code});

export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){
  if(!sameOriginBusinessRequest(request)) return fail(403,'PULSE_HISTORY_FORBIDDEN');
  const input=await pulseBoundedJson(request.body,24576).catch(()=>null);
  if(!input||typeof input!=='object'||!('command' in input)||!('actorId' in input)||typeof input.actorId!=='string') return fail(400,'PULSE_HISTORY_INVALID');
  const command=readPulseHistoryCommand(input.command);
  if(!command) return fail(400,'PULSE_HISTORY_INVALID');
  try{
    if((await cookies()).has(ROLE_SIMULATION_COOKIE)) return fail(403,'PULSE_HISTORY_FORBIDDEN');
    const {orgId}=await params;
    const context=await getUiContext(orgId);
    if(!context) return fail(401,'PULSE_HISTORY_AUTH_REQUIRED');
    const tenant=context.tenants.find(item=>item.id===orgId||item.slug===orgId);
    if(!tenant||!context.allowedModules.includes('ai')||!context.allowedModules.includes('documents')) return fail(403,'PULSE_HISTORY_FORBIDDEN');
    const db=await createClient();
    const [assurance,actor]=await Promise.all([db.auth.mfa.getAuthenticatorAssuranceLevel(),db.auth.getUser()]);
    if(actor.error||actor.data.user?.id!==input.actorId) return fail(403,'PULSE_HISTORY_FORBIDDEN');
    if(assurance.error) return fail(503,'PULSE_HISTORY_UNAVAILABLE');
    if(assurance.data.currentLevel!=='aal2') return fail(403,'PULSE_HISTORY_FORBIDDEN');
    const args={
      p_tenant:tenant.id,p_action:command.action,
      ...('threadId' in command?{p_thread:command.threadId}:{}),
      ...('turnId' in command?{p_turn:command.turnId,p_start:command.start}:{}),
      ...('text' in command?{p_text:command.text}:{}),
    };
    const replay=command.action==='append'?command.replay:undefined;
    const wantsContext=command.action==='list'||Boolean(replay);
    let result=wantsContext
      ? await db.rpc('p6_pulse_prompt_context' as never,{...args,...(replay?{p_replay:replay}:{})} as never)
      : await db.rpc('p6_pulse_prompt_threads' as never,args as never);
    let supportsContext=wantsContext;
    if(wantsContext && result.error?.code==='PGRST202'){
      if(command.action!=='list') return fail(503,'PULSE_HISTORY_CONTEXT_UNAVAILABLE');
      supportsContext=false;
      result=await db.rpc('p6_pulse_prompt_threads' as never,args as never);
    }
    if(result.error){
      if(result.error.code==='42501') return fail(403,'PULSE_HISTORY_FORBIDDEN');
      if(result.error.code==='P0002') return fail(404,'PULSE_HISTORY_NOT_FOUND');
      if(result.error.code==='54000') return fail(409,'PULSE_HISTORY_LIMIT');
      if(result.error.code==='22023') return fail(400,'PULSE_HISTORY_INVALID');
      return fail(503,'PULSE_HISTORY_UNAVAILABLE');
    }
    return reply(200,{data:result.data,...(command.action==='list'?{supportsContext}:{})});
  }catch(error){
    return error instanceof Error&&error.message==='TENANT_DENIED'
      ? fail(403,'PULSE_HISTORY_FORBIDDEN') : fail(503,'PULSE_HISTORY_UNAVAILABLE');
  }
}
