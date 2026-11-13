import { routeAi, type QuotaState, type AiUsageLedger } from '../../subscription/economics.ts';
import type { PlanCode } from '../../subscription/foundation.ts';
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
 /** Server-controlled maximum tokens/tools, prices and count. Unknown ceiling = refusal. */
 ceiling(model:'luna'|'sol',request:AiRequest):Promise<{units:number;costCeilingMicros:number}>;
 /** MUST enforce the same maximum; retries require a new reservation, never an unmetered fallback. */
 invoke(model:'luna'|'sol',request:AiRequest,ceiling:{units:number;costCeilingMicros:number}):Promise<Omit<AiUsageLedger,'tenantId'|'userId'|'subscriptionId'|'plan'|'feature'|'periodId'|'reservationId'>>;
}
export interface BoundedAiResultProvider<Result> {
 ceiling:BoundedAiProvider['ceiling'];
 invoke(...args:Parameters<BoundedAiProvider['invoke']>):Promise<{usage:Awaited<ReturnType<BoundedAiProvider['invoke']>>;result:Result}>;
}

/** The response becomes available only after the existing atomic usage settlement. */
export async function executeGuardedAiResult<Result>(request:AiRequest,repository:AiRepository,provider:BoundedAiResultProvider<Result>){
 const policy=await repository.resolveAuthenticatedPolicy(request);
 if(!policy.userId||policy.tenantId!==request.tenantId)throw Error('TENANT_DENIED');
 if(policy.plan==='solo'||!policy.allowed)throw Error('ENTITLEMENT_DENIED');
 if(!policy.available)throw Error('FEATURE_NOT_AVAILABLE'); // LOT5 delivery is always unavailable.
 const model=routeAi(policy.plan,policy.complexAuthorized,policy.pacing,policy.essentialTask);
 const ceiling=await provider.ceiling(model,request);
 const reservation=await repository.reserve(policy,ceiling); // NO provider invocation before this succeeds.
 const {usage,result}=await provider.invoke(model,request,ceiling);
 const ledger={...usage,tenantId:policy.tenantId,userId:policy.userId,subscriptionId:policy.subscriptionId,plan:policy.plan,feature:request.feature,periodId:reservation.state.periodId,reservationId:reservation.id};
 if(usage.estimatedProviderCostMicros>ceiling.costCeilingMicros)throw Error('PROVIDER_CEILING_VIOLATION'); // Hold reservation, alert and reconcile.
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
