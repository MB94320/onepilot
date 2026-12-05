import {hasLocalDemoContext} from '../ui/demoEnvironment.ts';
import {financePaymentTermsSupported,financePeriodChangedPatch,financePeriodCommandBusinessError,financePeriodCommandBounds,financePeriodRequiredScopes,parseFinancePeriodCommand,type FinancePeriodCommandPatch,type FinancePeriodWriteScope} from './periodCommand.ts';

/** The staged RPC is qualified against the dedicated DEMO schema only. */
export function financeUsesPeriodRpc(apiUrl?:string,localDemoUrl?:string,rehearsal=false){
 return apiUrl==='https://rstazhtzkfftspusooqc.supabase.co'
  || (rehearsal&&hasLocalDemoContext('localhost',apiUrl,localDemoUrl));
}

export class FinancePeriodCommandError extends Error {
 readonly code:string;
 readonly status:number;
 constructor(code:string,status:number){super(code);this.name='FinancePeriodCommandError';this.code=code;this.status=status;}
}

export function throwFinancePeriodConflict(error: {code: string; message: string} | null) {
 if(error?.code==='PT409'&&error.message==='FINANCE_PERIOD_CLOSURE_LOCKED'){
  throw new FinancePeriodCommandError('FINANCE_PERIOD_CLOSURE_LOCKED',409);
 }
 if(error?.code==='PT409'||error?.code==='40001')throw new FinancePeriodCommandError('FINANCE_PERIOD_CONFLICT',409);
}

type Period=Record<string,unknown>;
type Saved={id:string;updatedAt:string|null};
export type FinancePeriodCommandPort={
 resolveTenant:(reference:string)=>Promise<string>;
 authorizeCanonicalWrite:(organizationId:string)=>Promise<boolean>;
 authorizeScopes:(organizationId:string,scopes:readonly FinancePeriodWriteScope[],operation:'create'|'update')=>Promise<boolean>;
 projectExists:(organizationId:string,projectId:string)=>Promise<boolean>;
 readPeriod:(scope:{organizationId:string;projectId:string;recordId:string;periodStart:string})=>Promise<Period|null>;
 createPeriod:(row:FinancePeriodCommandPatch&{organization_id:string;project_id:string;period_start:string;period_end:string;earned_value?:number})=>Promise<Saved>;
 updatePeriod:(scope:{organizationId:string;projectId:string;recordId:string;periodStart:string;expectedUpdatedAt:string},patch:FinancePeriodCommandPatch)=>Promise<Saved|null>;
};

export async function executeFinancePeriodCommand(reference:string,input:unknown,port:FinancePeriodCommandPort):Promise<Saved>{
 let command;
 try{command=parseFinancePeriodCommand(input);}catch(error){
  throw new FinancePeriodCommandError(error instanceof Error?error.message:'FINANCE_PERIOD_INVALID_REQUEST',400);
 }
 const organizationId=await port.resolveTenant(reference);
 if(!await port.authorizeCanonicalWrite(organizationId))throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
 if(!await port.projectExists(organizationId,command.projectId))throw new FinancePeriodCommandError('FINANCE_PROJECT_NOT_FOUND',404);
 const bounds=financePeriodCommandBounds(command.period);
 if(command.operation==='create'){
  const changed=financePeriodChangedPatch(command.values);
  const requiredScopes=financePeriodRequiredScopes(changed);
  if(!requiredScopes.length||!await port.authorizeScopes(organizationId,requiredScopes,command.operation))throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
  if(!financePaymentTermsSupported(command.values.payment_terms_days))throw new FinancePeriodCommandError('FINANCE_PERIOD_INVALID_PAYMENT_TERMS',400);
  const final={...command.values,organization_id:organizationId,project_id:command.projectId,period_start:bounds.start,period_end:bounds.end};
  const businessError=financePeriodCommandBusinessError(final);
  if(businessError)throw new FinancePeriodCommandError(businessError,400);
  return port.createPeriod({...final,...(typeof command.values.production_amount==='number'?{earned_value:command.values.production_amount}:{})});
 }
 const scope={organizationId,projectId:command.projectId,recordId:command.recordId!,periodStart:command.periodStart!};
 const existing=await port.readPeriod(scope);
 if(!existing)throw new FinancePeriodCommandError('FINANCE_PERIOD_NOT_FOUND',404);
 if(existing.updated_at!==command.expectedUpdatedAt)throw new FinancePeriodCommandError('FINANCE_PERIOD_CONFLICT',409);
 const changed=financePeriodChangedPatch(command.values,existing);
 const requiredScopes=financePeriodRequiredScopes(changed);
 if(!requiredScopes.length)return {id:command.recordId!,updatedAt:command.expectedUpdatedAt};
 if(!await port.authorizeScopes(organizationId,requiredScopes,command.operation))throw new FinancePeriodCommandError('FINANCE_WRITE_DENIED',403);
 if(Object.hasOwn(changed,'payment_terms_days')&&!financePaymentTermsSupported(changed.payment_terms_days))throw new FinancePeriodCommandError('FINANCE_PERIOD_INVALID_PAYMENT_TERMS',400);
 const businessError=financePeriodCommandBusinessError({...existing,...changed},changed);
 if(businessError)throw new FinancePeriodCommandError(businessError,400);
 const saved=await port.updatePeriod({...scope,expectedUpdatedAt:command.expectedUpdatedAt!},changed);
 if(!saved)throw new FinancePeriodCommandError('FINANCE_PERIOD_CONFLICT',409);
 return saved;
}
