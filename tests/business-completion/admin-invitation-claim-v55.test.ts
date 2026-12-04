import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {createRequire} from "node:module";
import ts from "typescript";
import {createElement,type ComponentType} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import * as claimContract from "../../src/lib/admin/adminInvitationClaim.ts";
import {decideProxyAccess} from "../../src/lib/server/proxy/accessPolicy.ts";

const {invitationClaimToken,normalizeInvitationClaimId,parseInvitationClaimStatus,invitationReferencePath,readInvitationReference}=claimContract;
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

test("partial claim status projects the selected and missing modules before offering a code",()=>{
 const profile={required_modules:["profile","projects"],selected_modules:["profile"],missing_modules:["projects"],complete:false};
 const input={organization_id:tenant,invitation_id:invitation,state:"unsupported",expires_at:null,profile:{...profile,token}};
 assert.deepEqual(parseInvitationClaimStatus(input,tenant,invitation),{
  organization_id:tenant,invitation_id:invitation,state:"unsupported",expires_at:null,profile
 });
 assert.equal(parseInvitationClaimStatus({...input,state:"verified"},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,missing_modules:[]}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,complete:true}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,selected_modules:["profile","profile"]}},tenant,invitation),null);

 const complete={...profile,selected_modules:["profile","projects"],missing_modules:[],complete:true};
 assert.deepEqual(parseInvitationClaimStatus({...input,state:"unprepared",profile:complete},tenant,invitation)?.state,"unprepared");
});

test("preflight validates the exact selected/required difference and remains non-actionable on licence or plan drift",()=>{
 const profile={required_modules:["finance","projects"],selected_modules:["projects","quality"],
  missing_modules:["finance"],outside_modules:["quality"],complete:false,compatibility:"selection_mismatch"};
 const input={organization_id:tenant,invitation_id:invitation,state:"unsupported",expires_at:null,profile};
 assert.deepEqual(parseInvitationClaimStatus(input,tenant,invitation)?.profile,profile);
 assert.equal(parseInvitationClaimStatus(input,invitation,tenant),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,outside_modules:[]}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,compatibility:"complete"}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,compatibility:"licence_unavailable"}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,compatibility:"unexpected"}},tenant,invitation),null);
 const changed={...profile,selected_modules:["finance","projects"],missing_modules:[],outside_modules:[],compatibility:"plan_changed"};
 assert.equal(parseInvitationClaimStatus({...input,profile:changed},tenant,invitation)?.state,"unsupported");
 assert.equal(parseInvitationClaimStatus({...input,state:"verified",profile:changed},tenant,invitation),null);
 const selectionChanged={...changed,compatibility:"selection_changed"};
 assert.equal(parseInvitationClaimStatus({...input,profile:selectionChanged},tenant,invitation)?.state,"unsupported");
});

test("only the explicit server ceiling makes a valid proper subset actionable",()=>{
 const profile={required_modules:["finance","projects"],selected_modules:["projects"],
  missing_modules:["finance"],outside_modules:[],complete:false,compatibility:"partial_ceiling"};
 const input={organization_id:tenant,invitation_id:invitation,state:"verified",expires_at:null,profile};
 assert.deepEqual(parseInvitationClaimStatus(input,tenant,invitation)?.profile,profile);
 assert.equal(parseInvitationClaimStatus({...input,state:"unsupported"},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,compatibility:"selection_mismatch"}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,selected_modules:["obsolete"],outside_modules:["obsolete"],
  missing_modules:["finance","projects"]}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,selected_modules:[],missing_modules:["finance","projects"]}},tenant,invitation),null);
 assert.equal(parseInvitationClaimStatus({...input,profile:{...profile,selected_modules:["finance","projects"],missing_modules:[]}},tenant,invitation),null);
});

test("unsupported partial invitations show the exact refusal without offering another activation",()=>{
 const workspace=readFileSync("src/components/admin/AdminInvitationClaimPanel.tsx","utf8");
 assert.match(workspace,/partialProfile:"Le profil partiel de cette invitation ne peut pas être activé/);
 assert.match(workspace,/partialProfile:"This invitation’s partial profile cannot be activated/);
 assert.match(workspace,/error==="INVITATION_PARTIAL_PROFILE_UNSUPPORTED"\)\{\s+setToken\(""\);\s+setProblem\("partialProfile"\);\s+return;/);
 assert.match(workspace,/const action=problem==="partialProfile"\?null:/);
});

test("recipient page and verification endpoint require a genuine proxied session",()=>{
 assert.deepEqual(decideProxyAccess({pathname:"/invitation-rattachement",search:"",authenticated:false}),{
  kind:"redirect_login",nextPath:"/invitation-rattachement"
 });
 assert.deepEqual(decideProxyAccess({pathname:"/api/auth/invitation-claim",search:"",authenticated:false}),{kind:"api_unauthorized"});
 assert.deepEqual(decideProxyAccess({pathname:"/invitation-rattachement",search:"",authenticated:true}),{kind:"next"});
 const ui=readFileSync("src/app/invitation-rattachement/page.tsx","utf8");
 assert.match(ui,/fetch\("\/api\/auth\/invitation-claim",\{method:"POST"/);
 assert.match(ui,/readInvitationReference\(useSearchParams\(\)\)/);
 assert.doesNotMatch(ui,/localStorage|sessionStorage|\.get\("token"\)/);
 const route=readFileSync("src/lib/server/admin/invitationClaimRoutes.ts","utf8");
 assert.match(route,/db\.auth\.getUser\(\)/);
 assert.match(route,/receipt\.user_id!==auth\.data\.user\.id/);
 assert.match(route,/"Cache-Control":"private, no-store"/);
});

test("the handoff link survives sign-in and carries only two unique non-secret references",()=>{
 const path=invitationReferencePath(tenant.toUpperCase(),invitation);
 assert.ok(path);
 const url=new URL(path,"https://p6one.test");
 assert.deepEqual([...url.searchParams.entries()],[["organization",tenant],["invitation",invitation]]);
 assert.deepEqual(readInvitationReference(url.searchParams),{organizationId:tenant,invitationId:invitation});
 assert.equal(invitationReferencePath(tenant,token),null);
 assert.deepEqual(decideProxyAccess({pathname:url.pathname,search:url.search,authenticated:false}),{
  kind:"redirect_login",nextPath:path
 });
 for(const search of [url.search+"&token="+token,url.search+"&invitation="+tenant,
  "?organization="+tenant,"?organization="+tenant+"&invitation=invalid"]){
  assert.equal(readInvitationReference(new URLSearchParams(search)),null);
 }
});

test("the mounted recipient form prefills the references and requires the separate code",()=>{
 const path=invitationReferencePath(tenant,invitation);
 assert.ok(path);
 const search=new URL(path,"https://p6one.test").searchParams;
 const load=createRequire(import.meta.url);
 const contract=load("../../src/lib/admin/adminInvitationClaim.ts");
 const {outputText}=ts.transpileModule(readFileSync("src/app/invitation-rattachement/page.tsx","utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
 });
 const mock:Record<string,unknown>={
  "next/link":{default:({children}:{children:string})=>createElement("span",null,children)},
  "next/navigation":{useSearchParams:()=>search},
  "@/components/auth/AuthBrandFrame":{default:({children}:{children:React.ReactNode})=>createElement("main",null,children)},
  "@/components/admin/InvitationSelfAccountReference":{default:()=>null},
  "@/components/golden/GoldenPage":{goldenInputClassName:""},
  "@/components/p6/P6Primitives":{P6Button:({children,disabled}:{children:string;disabled:boolean})=>createElement("button",{disabled},children)},
  "@/components/p6/p6SelectorLanguage":{useP6SelectorLanguage:()=>"FR"},
  "@/lib/admin/adminInvitationClaim":contract,
 };
 const exports={} as {default:ComponentType};
 new Function("require","exports","fetch",outputText)(
  (id:string)=>Object.hasOwn(mock,id)?mock[id]:load(id),exports,()=>assert.fail("Unexpected invitation request"),
 );
 const markup=renderToStaticMarkup(createElement(exports.default));
 assert.match(markup,new RegExp('value="'+tenant+'"'));
 assert.match(markup,new RegExp('value="'+invitation+'"'));
 assert.match(markup,/type="password"[^>]+value=""/);
 assert.match(markup,/<button disabled="">Vérifier<\/button>/);
});

function mountRecipientReference({
 authError = false, aal2 = true, confirmed = true, simulated = false, userId = tenant,
} = {}) {
 const load = createRequire(import.meta.url);
 function compile(sourcePath: string, imports: Record<string, unknown>) {
  const {outputText} = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
   compilerOptions: {module: ts.ModuleKind.CommonJS},
  });
  const result = {};
  new Function("require", "exports", outputText)(
   (path: string) => Object.hasOwn(imports, path) ? imports[path] : load(path),
   result,
  );
  return result;
 }
 const contract = load("../../src/lib/admin/adminInvitationClaim.ts");
 const service = compile("src/lib/server/admin/invitationClaimRoutes.ts", {
  "server-only": {},
  "next/server": {NextResponse: Response},
  "next/headers": {cookies: async () => ({has: () => simulated})},
  "@/lib/business/requestSecurity": {},
  "@/lib/admin/adminContext": {},
  "@/lib/admin/adminInvitationClaim": contract,
  "@/lib/server/authorization/requireOrganizationAccess": {ROLE_SIMULATION_COOKIE: "test-simulation"},
  "./context": {},
  "@/lib/supabase/server": {
   createClient: async () => ({
    auth: {
     getUser: async () => ({
      data: {user: authError ? null : {
       id: userId, email: "fixture@example.test", email_confirmed_at: confirmed ? "2026-12-03" : undefined,
      }},
      error: authError ? new Error("No session") : null,
     }),
     mfa: {getAuthenticatorAssuranceLevel: async () => ({
      data: {currentLevel: aal2 ? "aal2" : "aal1"}, error: null,
     })},
    },
   }),
  },
 });
 return compile("src/app/api/auth/invitation-claim/route.ts", {
  "@/lib/server/admin/invitationClaimRoutes": service,
 }) as {GET(request: Request): Promise<Response>};
}

test("the real GET handler returns only the account on the verified session, even with a different requested ID", async () => {
 const route = mountRecipientReference({userId: tenant.toUpperCase()});
 const response = await route.GET(new Request("https://p6one.test/api/auth/invitation-claim?userId=" + invitation, {
  headers: {"sec-fetch-site": "same-origin"},
 }));
 assert.equal(response.status, 200);
 assert.equal(response.headers.get("cache-control"), "private, no-store");
 assert.equal(response.headers.get("referrer-policy"), "no-referrer");
 assert.equal(response.headers.has("access-control-allow-origin"), false);
 assert.deepEqual(await response.json(), {userId: tenant});
});

test("no account identity is returned outside the verified AAL2 session or to a different origin", async () => {
 const cases = [
  {options: {authError: true}, status: 401, code: "SESSION_REQUIRED"},
  {options: {aal2: false}, status: 403, code: "MFA_REQUIRED"},
  {options: {confirmed: false}, status: 403, code: "INVITATION_IDENTITY_UNVERIFIED"},
  {options: {userId: "invalid"}, status: 403, code: "INVITATION_IDENTITY_UNVERIFIED"},
  {options: {simulated: true}, status: 403, code: "ROLE_DENIED"},
  {options: {}, status: 403, code: "FORBIDDEN", site: "same-site"},
  {options: {}, status: 403, code: "FORBIDDEN", site: "cross-site"},
 ];
 for (const {options, status, code, site} of cases) {
  const request = new Request("https://p6one.test/api/auth/invitation-claim", {
   headers: {"sec-fetch-site": site ?? "same-origin"},
  });
  const response = await mountRecipientReference(options).GET(request);
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), {error: code});
 }
});

test("the recipient workspace makes reference disclosure and clipboard copy explicit", () => {
 const page = readFileSync("src/app/invitation-rattachement/page.tsx", "utf8");
 const reference = readFileSync("src/components/admin/InvitationSelfAccountReference.tsx", "utf8");
 assert.match(page, /<InvitationSelfAccountReference language=\{language\}/);
 assert.match(reference, /onClick=\{showReference\}/);
 assert.match(reference, /onClick=\{copyReference\}/);
 assert.match(reference, /navigator\.clipboard\.writeText\(userId\)/);
 assert.doesNotMatch(reference, /searchParams|localStorage|sessionStorage|token/);
});

test("the mounted reference workflow copies the result from the route only on explicit request", async () => {
 const state: unknown[] = [];
 const buttons = new Map<string, () => Promise<void>>();
 const clipboard: string[] = [];
 const route = mountRecipientReference();
 let cursor = 0;
 let requestCount = 0;
 const {outputText} = ts.transpileModule(
  readFileSync("src/components/admin/InvitationSelfAccountReference.tsx", "utf8"),
  {compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX}},
 );
 const load = createRequire(import.meta.url);
 const imports: Record<string, unknown> = {
  react: {useState(initial: unknown) {
   const index = cursor++;
   if (!(index in state)) state[index] = initial;
   return [state[index], (value: unknown) => {state[index] = value;}];
  }},
  "@/components/p6/P6Primitives": {P6Button({children, onClick}: {
   children: string; onClick: () => Promise<void>;
  }) {
   buttons.set(children, onClick);
   return createElement("button", null, children);
  }},
  "@/lib/admin/adminInvitationClaim": load("../../src/lib/admin/adminInvitationClaim.ts"),
 };
 const moduleExports: {default?: ComponentType<{language: "FR" | "EN"}>} = {};
 new Function("require", "exports", "fetch", "navigator", outputText)(
  (path: string) => imports[path] ?? load(path),
  moduleExports,
  async (path: string, init?: RequestInit) => {
   requestCount++;
   return route.GET(new Request("https://p6one.test" + path, init));
  },
  {clipboard: {writeText: async (value: string) => {clipboard.push(value);}}},
 );
 const Component = moduleExports.default;
 assert.ok(Component);
 function render() {
  cursor = 0;
  buttons.clear();
  return renderToStaticMarkup(createElement(Component!, {language: "EN"}));
 }

 assert.match(render(), /Show my reference/);
 assert.equal(requestCount, 0);
 assert.deepEqual(clipboard, []);
 await buttons.get("Show my reference")?.();
 assert.match(render(), new RegExp(tenant));
 assert.equal(requestCount, 1);
 assert.deepEqual(clipboard, []);
 const copy = buttons.get("Copy reference");
 assert.ok(copy);
 await copy();
 assert.deepEqual(clipboard, [tenant]);
 assert.match(render(), /Reference copied/);
});
