import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {invitationClaimToken,normalizeInvitationClaimId,parseInvitationClaimStatus} from "../../src/lib/admin/adminInvitationClaim.ts";
import {decideProxyAccess} from "../../src/lib/server/proxy/accessPolicy.ts";

const tenant="12345678-0000-4000-8000-123456789abc";
const invitation="abcdef00-0000-4000-8000-123456789abc";
const token="f".repeat(64);

test("claim status checks subject, known state and expiry and never returns the token",()=>{
 const data={organization_id:tenant,invitation_id:invitation,state:"verified",expires_at:"2026-12-03T11:24:00.000Z",token};
 assert.deepEqual(parseInvitationClaimStatus(data,tenant,invitation),{
  organization_id:tenant,invitation_id:invitation,state:"verified",expires_at:data.expires_at
 });
 assert.equal(parseInvitationClaimStatus(data,invitation,tenant),null);
 assert.equal(parseInvitationClaimStatus({...data,state:"unexpected"},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...data,expires_at:"yesterday"},tenant,invitation),null);
 assert.equal(normalizeInvitationClaimId(tenant.toUpperCase()),tenant);
 assert.equal(normalizeInvitationClaimId("other-tenant"),null);
 assert.equal(invitationClaimToken.test(token),true);
 assert.equal(invitationClaimToken.test(token.slice(1)),false);
});

test("recipient page and verification endpoint require a genuine proxied session",()=>{
 assert.deepEqual(decideProxyAccess({pathname:"/invitation-rattachement",search:"",authenticated:false}),{
  kind:"redirect_login",nextPath:"/invitation-rattachement"
 });
 assert.deepEqual(decideProxyAccess({pathname:"/api/auth/invitation-claim",search:"",authenticated:false}),{kind:"api_unauthorized"});
 assert.deepEqual(decideProxyAccess({pathname:"/invitation-rattachement",search:"",authenticated:true}),{kind:"next"});
 const ui=readFileSync("src/app/invitation-rattachement/page.tsx","utf8");
 assert.match(ui,/fetch\("\/api\/auth\/invitation-claim",\{method:"POST"/);
 assert.doesNotMatch(ui,/searchParams|localStorage|sessionStorage/);
 const route=readFileSync("src/lib/server/admin/invitationClaimRoutes.ts","utf8");
 assert.match(route,/db\.auth\.getUser\(\)/);
 assert.match(route,/receipt\.user_id!==auth\.data\.user\.id/);
 assert.match(route,/"Cache-Control":"private, no-store"/);
});
