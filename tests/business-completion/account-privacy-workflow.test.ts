import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/supabase/database.types.ts";
import { privacyRequestDetailKey, readPrivacyRequestDetail, requestedPrivacyRequestId } from "../../src/lib/profile/privacyRequestDetail.ts";
import { getAccountPrivacyCopy } from "../../src/components/profile/accountPrivacyCopy.ts";
import { canSubmitPrivacyRequest, hasPrivacySubmissionReceipt, organizationPrivacyFromProfileHref, privacyProfileReturnHref, privacySubmissionRequestId, privacyRequestTypes, profilePrivacyOrganizations, selectedPrivacyRequest, validPrivacyReason } from "../../src/lib/profile/privacyRequest.ts";
import {mergeWorkspaceQuery,readWorkspaceQuery} from "../../src/lib/p6-ui/workspaceQuery.ts";

test("privacy request availability is scoped to active membership in the current tenant", () => {
  const now = Date.parse("2026-11-13T10:00:00Z");
  const active = { organization_id: "ASTERIA", status: "active", starts_at: "2026-11-01T00:00:00Z" };
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [active], now), true);
  assert.equal(canSubmitPrivacyRequest("ORION", [active], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, suspended_at: "2026-11-09T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, revoked_at: "2026-11-09T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, starts_at: "2026-11-14T00:00:00Z" }], now), false);
  assert.equal(canSubmitPrivacyRequest("ASTERIA", [{ ...active, ends_at: "2026-11-13T10:00:00Z" }], now), false);
});

test("privacy request validates the reason and requires a matching audited submission receipt", () => {
  assert.equal(validPrivacyReason("    sept    "), false);
  assert.equal(validPrivacyReason("   reason text   "), true);
  assert.equal(validPrivacyReason("x".repeat(2001)), false);
  const receipt = { request_id: "6b065c1d-c3ba-4954-9c78-29888a21511d", status: "submitted", request_type: "erasure" };
  assert.equal(hasPrivacySubmissionReceipt(receipt, "erasure"), true);
  assert.equal(hasPrivacySubmissionReceipt(receipt, "rectification"), false);
  assert.equal(hasPrivacySubmissionReceipt({ ...receipt, status: "completed" }, "erasure"), false);
  assert.equal(hasPrivacySubmissionReceipt({ ...receipt, request_id: "invalid" }, "erasure"), false);
  assert.equal(hasPrivacySubmissionReceipt(null, "erasure"), false);
});

test("active privacy route preserves the self-service RPC, localized receipts and partial data states", () => {
  const route = readFileSync("src/app/[orgId]/(protected)/account/privacy/page.tsx", "utf8");
  const page = readFileSync("src/components/profile/AccountPrivacyPage.tsx", "utf8");
  const fr = getAccountPrivacyCopy("FR");
  const en = getAccountPrivacyCopy("EN");
  assert.deepEqual(Object.keys(fr), Object.keys(en));
  assert.deepEqual(Object.keys(fr.types), privacyRequestTypes);
  assert.deepEqual(Object.keys(en.statuses), Object.keys(fr.statuses));
  assert.equal(en.statuses.in_review, "Under review");
  assert.match(en.submitted, /recorded and audited/);
  assert.match(route, /<AccountPrivacyPage params=\{params\}/);
  assert.match(page, /<P6PageShell composition=/);
  assert.match(page, /const organizationMatchesRoute=Boolean\(organization&&\(organization\.id===orgId\|\|organization\.slug===orgId\)\)/);
  assert.match(page, /const tenantId = organizationMatchesRoute \? organization\?\.id : undefined/);
  assert.match(page, /\.eq\("organization_id", tenantId\)\.eq\("user_id", rawUser.id\)/);
  assert.match(page, /partial: requests.count !== requests.data.length/);
  assert.match(page, /query\.data\.partial && <P6CoverageNotice title=\{copy\.partialTitle\} tone="warning">\{copy\.partial\}<\/P6CoverageNotice>/);
  assert.equal(fr.partialTitle, "Historique partiel");
  assert.match(fr.partial, /recherche et les filtres.*demandes chargées/);
  assert.equal(en.partialTitle, "Partial history");
  assert.match(en.partial, /search and filters.*requests that were loaded/);
  assert.match(page, /list_my_applicable_retention_policies/);
  assert.match(page, /submit_account_privacy_request/);
  assert.match(page, /const requestId=privacySubmissionRequestId\(data,requestType\)/);
  assert.match(page, /useP6CanonicalDirtyGuard/);
  assert.doesNotMatch(page, /\.delete\(|error\.message/);
});

test("a submission receipt links the exact request only after a successful scoped read",()=>{
 const receipt={request_id:'6B065C1D-C3BA-4954-9C78-29888A21511D',status:'submitted',request_type:'rectification'};
 assert.equal(privacySubmissionRequestId(receipt,'rectification'),receipt.request_id.toLowerCase());
 assert.equal(privacySubmissionRequestId(receipt,'export'),null);
 const page=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
 assert.match(page,/visibleReceipt=receipt\?\.tenantId===tenantId&&receipt\?\.userId===rawUser\?\.id/);
 assert.match(page,/queryClient\.fetchQuery\(\{[\s\S]*?readPrivacyRequestDetail\(createClient\(\),visibleReceipt\.tenantId,visibleReceipt\.userId,visibleReceipt\.requestId,signal\)[\s\S]*?if\(receiptScope\.current!==scopeKey\)return;/);
 assert.match(page,/updateScope\(\{privacyRequest:visibleReceipt\.requestId\}\)/);
 assert.equal(getAccountPrivacyCopy('EN').follow,'Track this request');
 assert.equal(getAccountPrivacyCopy('FR').follow,'Suivre cette demande');
});

test("history details restore only a request present in the signed-in account history",()=>{
  const row={id:'6b065c1d-c3ba-4954-9c78-29888a21511d',reason:'Private request text'};
  const defaults={privacyStatus:'',privacyRequest:''};
  const open=new URLSearchParams(mergeWorkspaceQuery(new URLSearchParams('privacyStatus=submitted'),defaults,{privacyRequest:row.id}));
  assert.equal(open.has('reason'),false);
  assert.equal(selectedPrivacyRequest(readWorkspaceQuery(open,defaults).privacyRequest,[row]),row);
  assert.equal(selectedPrivacyRequest(row.id.toUpperCase(),[row]),row);
  assert.equal(selectedPrivacyRequest(row.id,[]),null);
  assert.equal(selectedPrivacyRequest(row.id,[row,row]),null);
  assert.equal(selectedPrivacyRequest('malformed',[row]),null);
  const closed=new URLSearchParams(mergeWorkspaceQuery(open,defaults,{privacyRequest:''}));
  assert.equal(closed.get('privacyStatus'),'submitted');
  assert.equal(closed.has('privacyRequest'),false);
  const page=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
  assert.match(page,/requestedPrivacyRequestId\(requestSelections\)/);
  assert.match(page,/tenantId&&userId&&!isLoadingAuth&&requestedId&&detail\.isSuccess&&!detail\.isFetching&&!detail\.isPlaceholderData\s*\?detail\.data:null/);
  assert.match(page,/onSelect=\{row=>updateScope\(\{privacyRequest:row\.id\}\)\}/);
  assert.match(page,/selected\.reason\|\|copy\.unknown/);
});

test("a request outside the loaded register opens by exact account and tenant after reload",async()=>{
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const tenant='a5700000-0000-4000-8000-000000000001';
 const user='a5e00000-0000-4000-8000-000000000001';
 const row={id,request_type:'rectification',status:'submitted',reason:'Synthetic request',created_at:'2026-02-01',updated_at:'2026-02-01',handled_at:null};
 const calls:URL[]=[];
 let nextRows:unknown[]=[row];
 let failed=false;
 let refused=false;
 const signal=new AbortController().signal;
 const client=createClient<Database>('http://supabase.invalid','synthetic',{
  auth:{persistSession:false,autoRefreshToken:false},
  global:{fetch:async (input,init)=>{
   const url=new URL(String(input));
   calls.push(url);
   assert.equal(init?.signal,signal);
   if(refused)return Response.json({code:'42501',message:'refused'},{status:403});
   if(failed)return Response.json({code:'PGRST000',message:'backend detail'},{status:500});
   return Response.json(nextRows);
  }},
 });
 const load=(orgId=tenant,userId=user,requestId=id)=>readPrivacyRequestDetail(client,orgId,userId,requestId,signal);
 const reload=new URLSearchParams('privacyStatus=submitted&privacyRequest='+id.toUpperCase());
 assert.equal(requestedPrivacyRequestId(reload.getAll('privacyRequest')),id);
 assert.equal(requestedPrivacyRequestId([id,id]),null);
 assert.equal(requestedPrivacyRequestId(['invalid']),null);
 assert.equal(selectedPrivacyRequest(id,[]),null);
 assert.deepEqual(await load(),row);
 assert.equal(calls[0].pathname,'/rest/v1/account_privacy_requests');
 for(const [key,value] of [['organization_id',tenant],['user_id',user],['id',id]])assert.equal(calls[0].searchParams.get(key),'eq.'+value);
 assert.equal(calls[0].searchParams.has('limit'),false);
 assert.notDeepEqual(privacyRequestDetailKey(tenant,user,id),privacyRequestDetailKey(tenant,'other',id));
 assert.notDeepEqual(privacyRequestDetailKey(tenant,user,id),privacyRequestDetailKey('other',user,id));
 assert.equal(await load(tenant,user,'invalid'),null);
 assert.equal(calls.length,1);
 nextRows=[];
 assert.equal(await load(),null);
 nextRows=[{...row,id:tenant}];
 assert.equal(await load(),null);
 refused=true;
 assert.equal(await load(),null);
 refused=false;
 failed=true;
 await assert.rejects(load(),/^Error: PRIVACY_DETAIL_UNAVAILABLE$/);
});

test('the Profile-wide history distinguishes read failures and restores the selected request without changing filters',()=>{
 const id='6b065c1d-c3ba-4954-9c78-29888a21511d';
 const defaults={profile_privacy_request:''};
 const initial=new URLSearchParams('profile_section=privacy&table.profile-privacy.search=submitted');
 const loaded=new URLSearchParams(mergeWorkspaceQuery(initial,defaults,{profile_privacy_request:id}));
 const row={id,request_type:'rectification',status:'submitted'};
 const selection=loaded.getAll('profile_privacy_request');
 assert.deepEqual(selection,[id]);
 assert.equal(selectedPrivacyRequest(selection[0],[row]),row);
 assert.equal(selectedPrivacyRequest(selection[0],[]),null);
 const closed=new URLSearchParams(mergeWorkspaceQuery(loaded,defaults,{profile_privacy_request:''}));
 assert.equal(closed.has('profile_privacy_request'),false);
 assert.equal(closed.get('profile_section'),'privacy');
 assert.equal(closed.get('table.profile-privacy.search'),'submitted');
 const workspace=readFileSync('src/components/profile/ProfileWorkspace.tsx','utf8');
 const history=readFileSync('src/components/profile/ProfilePrivacyHistory.tsx','utf8');
 assert.match(workspace,/section==='privacy'&&<ProfilePrivacyHistory model=\{model\} language=\{language\}/);
 assert.match(history,/selection\.length===1\?selectedPrivacyRequest\(selection\[0\],model\.privacy\):null/);
 assert.match(history,/model\.unavailable\.includes\('Demandes de confidentialité'\)\?<P6CoverageNotice/);
 assert.match(history,/formatP6DateTime\(value,\{locale,fallback:copy\.unknown\}\)/);
 assert.match(history,/model\.organizations\.find\(row=>row\.id===selected\.organization_id\)/);
 assert.match(history,/organization\?\.status==='active'\?organizationPrivacyFromProfileHref\(organization\.id,selected\.id\)/);
 assert.match(getAccountPrivacyCopy('FR').profile.coverage,/50 demandes les plus récentes/);
 assert.match(getAccountPrivacyCopy('EN').profile.coverage,/50 most recent requests/);
});

test('a first privacy request can be prepared from Profile only in a loaded organization with an active membership',()=>{
 const a={id:'a1111111-1111-4111-8111-111111111111',name:'A'};
 const b={id:'b1111111-1111-4111-8111-111111111111',name:'B'};
 const c={id:'c1111111-1111-4111-8111-111111111111',name:'C'};
 const now=Date.parse('2026-11-14');
 const active={status:'active',starts_at:'2026-11-01'};
 assert.deepEqual(profilePrivacyOrganizations([a,b],[{...active,organization_id:a.id},{...active,organization_id:b.id,ends_at:'2026-11-14'},{...active,organization_id:c.id}],now),[a]);
 assert.deepEqual(profilePrivacyOrganizations([a],[],now),[]);
 assert.equal(organizationPrivacyFromProfileHref('../other'),null);
 assert.equal(organizationPrivacyFromProfileHref(a.id),`/${a.id}/account/privacy?privacyOrigin=profile#privacy-rights`);
 assert.equal(organizationPrivacyFromProfileHref(a.id,b.id),`/${a.id}/account/privacy?privacyOrigin=profile&privacyRequest=${b.id}`);
 assert.equal(privacyProfileReturnHref(['profile']),'/profile?profile_section=privacy');
 assert.equal(privacyProfileReturnHref(['profile'],b.id.toUpperCase()),`/profile?profile_section=privacy&profile_privacy_request=${b.id}`);
 assert.equal(privacyProfileReturnHref(['profile'],'foreign'),'/profile?profile_section=privacy');
 assert.equal(privacyProfileReturnHref(['profile','profile']),null);
 assert.equal(privacyProfileReturnHref(['https://external.invalid']),null);
 const profile=readFileSync('src/components/profile/ProfilePrivacyHistory.tsx','utf8');
 const account=readFileSync('src/components/profile/AccountPrivacyPage.tsx','utf8');
 assert.match(profile,/profilePrivacyOrganizations\(model\.organizations,memberships\)/);
 assert.match(profile,/organizationPrivacyFromProfileHref\(tenant\.id\)/);
 assert.match(account,/id="privacy-rights"/);
 assert.match(account,/privacyProfileReturnHref\(searchParams\.getAll\('privacyOrigin'\),selected\?\.id\)/);
 assert.match(account,/profileReturnHref&&<Link prefetch=\{false\}/);
 assert.match(account,/useP6CanonicalDirtyGuard\(Boolean\(requestType && reason\), pending\)/);
 assert.equal(getAccountPrivacyCopy('EN').profile.back,'Back to profile privacy');
 assert.equal(getAccountPrivacyCopy('FR').profile.prepare,'Préparer une demande');
});
