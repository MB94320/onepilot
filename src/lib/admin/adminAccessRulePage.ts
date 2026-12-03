import type {AdminUserExplicitRule} from './adminUserAccessScope';

export type AdminAccessRuleCursor = {created_at:string;id:string};
type RulePage = {
 rules:AdminUserExplicitRule[];
 coverage:{from_start:boolean;has_more:boolean;returned:number};
 next_cursor:AdminAccessRuleCursor|null;
};

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function readAdminAccessRulePage(raw:unknown,tenant:string,recipient:string,fromStart:boolean):RulePage{
 if(!raw||typeof raw!=='object')throw Error('ADMIN_RULE_PAGE_UNAVAILABLE');
 const page=raw as Partial<RulePage> & {organization_id?:string;recipient_id?:string};
 const {rules,coverage,next_cursor:next}=page;
 const validCursor=next!==null&&next!==undefined&&typeof next.created_at==='string'&&Number.isFinite(Date.parse(next.created_at))
  &&typeof next.id==='string'&&uuid.test(next.id);
 if(page.organization_id!==tenant||page.recipient_id!==recipient||!Array.isArray(rules)||rules.length>50
  ||rules.some(rule=>rule?.organization_id!==tenant||rule.user_id!==recipient||(rule.effect!=='allow'&&rule.effect!=='deny'))
  ||new Set(rules.map(rule=>rule.id)).size!==rules.length
  ||coverage?.from_start!==fromStart||typeof coverage.has_more!=='boolean'||coverage.returned!==rules.length
  ||(coverage.has_more?(!validCursor||rules.at(-1)?.id!==next.id):next!==null)){
  throw Error('ADMIN_RULE_PAGE_UNAVAILABLE');
 }
 return {rules,coverage,next_cursor:next??null};
}
