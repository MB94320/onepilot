import { routeAi, type QuotaState, type AiUsageLedger } from '../../subscription/economics.ts';
import { hasIncludedAi, planCodes, type PlanCode } from '../../subscription/foundation.ts';
export type AiRequest={tenantId:string;feature:string;prompt:string};
export type TrustedAiPolicy={tenantId:string;userId:string;subscriptionId:string;plan:PlanCode;available:boolean;allowed:boolean;complexAuthorized:boolean;essentialTask:boolean;pacing:boolean};
export interface AiRepository{
 /** Resolve Auth, tenant boundary, permission/scope, subscribed version and delivery; NEVER from request claims. */
 resolveAuthenticatedPolicy(request:AiRequest):Promise<TrustedAiPolicy>;
 /** Atomic multi-call reservation; enforces quotaDecision under a tenant+user lock, idempotent reservation IDs. */
 reserve(policy:TrustedAiPolicy,request:{units:number;costCeilingMicros:number}):Promise<{id:string;state:QuotaState}>;
 /** Settle actual usage with ledger. Ambiguous failures keep reservation pending until reconciliation. */
 settle(reservationId:string,ledger:AiUsageLedger):Promise<void>;
}
export interface BoundedAiProvider{
 /** Price only the feature. Tenant context and prompt are sent only after admission. */
 ceiling(model:'luna'|'sol',request:Pick<AiRequest,'feature'>):Promise<{units:number;costCeilingMicros:number}>;
 /** MUST enforce the same maximum; retries require a new reservation, never an unmetered fallback. */
 invoke(model:'luna'|'sol',request:AiRequest,ceiling:{units:number;costCeilingMicros:number}):Promise<Omit<AiUsageLedger,'tenantId'|'userId'|'subscriptionId'|'plan'|'feature'|'periodId'|'reservationId'>>;
}
export interface BoundedAiResultProvider<Result> {
 ceiling:BoundedAiProvider['ceiling'];
 invoke(...args:Parameters<BoundedAiProvider['invoke']>):Promise<{usage:Awaited<ReturnType<BoundedAiProvider['invoke']>>;result:Result}>;
}

function hasIdentifier(value: unknown): value is string {
 return typeof value==='string' && value.trim().length>0;
}

function safeCount(value: number) {
 return Number.isSafeInteger(value) && value >= 0;
}

function verifyReservation(policy: TrustedAiPolicy, reservation: Awaited<ReturnType<AiRepository['reserve']>>,
 ceiling: Awaited<ReturnType<BoundedAiProvider['ceiling']>>) {
 const {state,id}=reservation;
 if(!hasIdentifier(id)||!hasIdentifier(state?.periodId)||state.tenantId!==policy.tenantId||
  state.userId!==policy.userId||state.subscriptionId!==policy.subscriptionId)throw Error('AI_RESERVATION_SCOPE_MISMATCH');

 const {allocation,consumed,reserved,hardCapMicros,providerCostMicros,reservedCostMicros}=state;
 if(![allocation,consumed,reserved,hardCapMicros,providerCostMicros,reservedCostMicros].every(safeCount)||
  reserved<ceiling.units||reservedCostMicros<ceiling.costCeilingMicros||
  reserved>allocation-consumed||reservedCostMicros>hardCapMicros-providerCostMicros)throw Error('AI_RESERVATION_INVALID');
}

function verifyUsage(usage: Awaited<ReturnType<BoundedAiProvider['invoke']>>, maximumCost: number) {
 const {inputTokens,cachedInputTokens,outputTokens,toolCostMicros,estimatedProviderCostMicros}=usage;
 if(![inputTokens,cachedInputTokens,outputTokens,toolCostMicros,estimatedProviderCostMicros].every(safeCount)||
  cachedInputTokens>inputTokens||toolCostMicros>estimatedProviderCostMicros||
  !Number.isFinite(Date.parse(usage.occurredAt)))throw Error('PROVIDER_USAGE_INVALID');
 if(estimatedProviderCostMicros>maximumCost)throw Error('PROVIDER_CEILING_VIOLATION');
}

/** The response becomes available only after the existing atomic usage settlement. */
export async function executeGuardedAiResult<Result>(request:AiRequest,repository:AiRepository,provider:BoundedAiResultProvider<Result>){
 if(!/^ai\.[a-z][a-z0-9._-]{0,62}$/.test(request.feature))throw Error('INVALID_AI_FEATURE');
 const policy=await repository.resolveAuthenticatedPolicy(request);
 if(!hasIdentifier(request.tenantId)||!hasIdentifier(policy.userId)||!hasIdentifier(policy.subscriptionId)||policy.tenantId!==request.tenantId)
  throw Error('TENANT_DENIED');
 if(!planCodes.includes(policy.plan)||!hasIncludedAi(policy.plan)||policy.allowed!==true)throw Error('ENTITLEMENT_DENIED');
 if(policy.available!==true)throw Error('FEATURE_NOT_AVAILABLE');
 const model=routeAi(policy.plan,policy.complexAuthorized,policy.pacing,policy.essentialTask);
 const ceiling=await provider.ceiling(model,{feature:request.feature});
 if(!safeCount(ceiling.units)||!safeCount(ceiling.costCeilingMicros)||ceiling.units===0||ceiling.costCeilingMicros===0)
  throw Error('COST_CEILING_REQUIRED');
 const reservation=await repository.reserve(policy,ceiling);
 verifyReservation(policy,reservation,ceiling);
 const {usage,result}=await provider.invoke(model,request,ceiling);
 // Invalid or ambiguous usage leaves the reservation pending for reconciliation.
 verifyUsage(usage,ceiling.costCeilingMicros);
 const ledger={...usage,tenantId:policy.tenantId,userId:policy.userId,subscriptionId:policy.subscriptionId,plan:policy.plan,feature:request.feature,periodId:reservation.state.periodId,reservationId:reservation.id};
 await repository.settle(reservation.id,ledger);
 return {ledger,result};
}

export async function executeGuardedAi(request:AiRequest,repository:AiRepository,provider:BoundedAiProvider){
 const {ledger}=await executeGuardedAiResult(request,repository,{
  ceiling:(model,request)=>provider.ceiling(model,request),
  invoke:async(model,request,ceiling)=>({usage:await provider.invoke(model,request,ceiling),result:undefined}),
 });
 return ledger;
}
