import { recoveryDeploymentPolicy,useDemoSessionRecoveryGuard as demoSessionRecoveryGuardEnabled,type RecoveryEnvironment } from "../auth/mfaRecoveryDeployment.ts";
import { privateDemoForHost } from "../server/auth/privateDemo.ts";

export type AdminPlatformRuntimeConfiguration = {
 demo:"entry"|"instance"|"unmatched";
 recovery:"demo_guard"|"production_policy"|"qa_policy"|"not_configured"|"invalid";
 delaySeconds:300|86400|null;
};

/** Project only operational states and their policy delay. Never return environment values. */
export function projectAdminPlatformRuntimeConfiguration(env:RecoveryEnvironment,host:string|null):AdminPlatformRuntimeConfiguration {
 const demo=privateDemoForHost(env,host)?.mode??"unmatched";
 try{
  if(demoSessionRecoveryGuardEnabled(env))return {demo,recovery:"demo_guard",delaySeconds:null};
  const policy=recoveryDeploymentPolicy(env);
  if(!policy)return {demo,recovery:"not_configured",delaySeconds:null};
  return {demo,recovery:policy.kind==="qa"?"qa_policy":"production_policy",delaySeconds:policy.securityDelaySeconds};
 }catch{
  return {demo,recovery:"invalid",delaySeconds:null};
 }
}
