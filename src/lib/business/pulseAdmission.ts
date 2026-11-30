export type PulseQuota = {
 period:string;
 currency:'EUR';
 limitCents:number|null;
 committedCents:number|null;
 remainingCents:number|null;
};

const cents=(value:number|null):value is number=>value!==null&&Number.isSafeInteger(value)&&value>=0;

/** The committed amount must come from the ledger, including outstanding reservations. */
export function pulseQuota(period:string,limitCents:number|null,committedCents:number|null):PulseQuota {
 const limit=cents(limitCents)?limitCents:null;
 const committed=cents(committedCents)?committedCents:null;
 return {period,currency:'EUR',limitCents:limit,committedCents:committed,
  remainingCents:limit===null||committed===null?null:Math.max(0,limit-committed)};
}

export function pulseRouteDecision(input:{
 mode:'included'|'byok';
 connected:boolean;
 quota:PulseQuota;
 estimatedCents:number|null;
 approval:boolean;
 fallback:boolean;
 fallbackConsent:boolean;
}) {
 if(input.mode==='byok'&&!input.connected)return 'provider_not_connected';
 if(!input.approval)return 'budget_approval_required';
 if(input.mode==='byok'&&input.fallback&&!input.fallbackConsent)return 'provider_consent_required';
 if(input.quota.remainingCents===null||!cents(input.estimatedCents))return 'quota_unavailable';
 if(input.quota.remainingCents===0||input.estimatedCents>input.quota.remainingCents)return 'quota_exhausted';
 return 'reservation_required';
}
