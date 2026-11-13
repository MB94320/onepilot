import { createClient } from '@supabase/supabase-js';
import { pathToFileURL } from 'node:url';
import { deliverMfaNotifications } from '../src/lib/server/auth/mfaRecoveryNotificationDelivery.ts';
import { assertRecoveryDatabasePolicy, recoveryDeploymentPolicy } from '../src/lib/auth/mfaRecoveryDeployment.ts';

/** Server-only worker transport. Uses a secret injected by the hosting system,
 * never the Supabase credential as an external notification credential. */
export function notificationWebhook({ endpoint, origin, credential, fetcher = fetch }) {
  const target = new URL(endpoint);
  if (target.protocol !== 'https:' || target.origin !== origin || target.username || target.password || target.hash || target.search
    || !credential || /[\r\n]/.test(credential)) throw new Error('MFA_NOTIFICATION_CONFIGURATION_REQUIRED');
  return async message => {
    const response = await fetcher(target, { method:'POST', redirect:'error', signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json','Authorization':`Bearer ${credential}`,'Idempotency-Key':message.idempotencyKey}, body:JSON.stringify(message) });
    return { accepted:response.ok };
  };
}
export function notificationControl(client) {
  return async (action,input) => {
    const result=await client.rpc('p6one_mfa_recovery_control',{p_action:action,p_actor:null,p_session:null,p_input:input});
    if(result.error || result.data?.error) throw new Error('MFA_NOTIFICATION_CONTROL_UNAVAILABLE');
    return result.data;
  };
}
/** One bounded batch, called by the approved private scheduler. No inbound
 * public admin endpoint, no browser credential, no implicit QA fallback. */
export async function runNotificationBatch(env,fetcher=fetch) {
  const policy=recoveryDeploymentPolicy(env);
  if(policy?.kind!=='production'||!env.SUPABASE_SERVICE_ROLE_KEY||env.P6ONE_MFA_NOTIFICATION_TOKEN===env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('MFA_NOTIFICATION_CONFIGURATION_REQUIRED');
  const client=createClient(policy.authOrigin,env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,debug:false},
   global:{fetch:async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
    if(url.origin!==policy.authOrigin||url.pathname!=='/rest/v1/rpc/p6one_mfa_recovery_control') throw new Error('MFA_NOTIFICATION_CONTROL_ORIGIN_REFUSED');
    return fetcher(input,{...init,redirect:'error',signal:AbortSignal.timeout(10000)});
   }}});
  const control=notificationControl(client);
  assertRecoveryDatabasePolicy(policy,await control('deployment',{}));
  const transport=notificationWebhook({endpoint:env.P6ONE_MFA_NOTIFICATION_ENDPOINT,origin:env.P6ONE_MFA_NOTIFICATION_ORIGIN,
    credential:env.P6ONE_MFA_NOTIFICATION_TOKEN,fetcher});
  return deliverMfaNotifications(control,transport);
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const mode=process.argv[2];
  try {
   if(mode==='--once') console.log(JSON.stringify(await runNotificationBatch(process.env)));
   else if(mode==='--check-contract') console.log(JSON.stringify({serverOnly:true,requires:['P6ONE_MFA_NOTIFICATION_ENDPOINT','P6ONE_MFA_NOTIFICATION_ORIGIN','P6ONE_MFA_NOTIFICATION_TOKEN'],externalDeliveryExecuted:false}));
   else throw new Error('MFA_NOTIFICATION_USE_APPROVED_SERVER_SCHEDULER');
  }catch{console.error('MFA_NOTIFICATION_BATCH_NOT_CONFIRMED');process.exitCode=1;}
}
// Export the official SDK factory for an approved host, without reading env here.
export { createClient };
