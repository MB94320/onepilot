import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {adminDisplay} from "../../src/lib/admin/adminPresentation.ts";

test("business presentation distinguishes canonical fields without displaying technical role/module labels",()=>{
 assert.equal(adminDisplay("role","admin"),"Tenant Admin");
 assert.equal(adminDisplay("modules","profile, projects, documents"),"Profil, Projets, Documents");
 assert.equal(adminDisplay("billing_cycle","annual"),"Annuel");
 assert.equal(adminDisplay("result","success"),"Réussite");
 assert.equal(adminDisplay("aal","aal1"),"Niveau standard");
 assert.equal(adminDisplay("delivery_state","READY_TO_SEND"),"Prête à envoyer");
 assert.match(String(adminDisplay("price_monthly",14.9)),/14,90/);
 assert.equal(adminDisplay("created_at","invalid"),"Non renseigné");
 assert.equal(adminDisplay("status",null),null);
});
test("new plan action reuses audited installed command, confirms a valid dirty change and never triggers billing",()=>{
 const source=readFileSync("src/components/admin/AdminSubscriptionActions.tsx","utf8");
 for(const text of ['context.scope!=="platform"','context.authoritySource!=="platform_superadmin"','action:"change_plan"','!dirty || !valid','confirmedAdminPlanChange','router.refresh()','P6Modal','historique reste conservé'])assert.ok(source.includes(text));
 assert.ok(!/stripe|service_role|assign_platform_subscription/.test(source));
});
test("security, alerts, sessions and analytics are distinct and use authorized real sources",()=>{
 const source=readFileSync("src/lib/server/admin/readModelCore.ts","utf8");
 assert.ok(source.includes('section === "alerts"'));
 assert.ok(source.includes('row.mfa===false'));
 assert.ok(source.includes('assertTenantProjection(context,identityRows)'));
 assert.ok(source.includes('["overview","analytics"].includes(section)'));
 const ui=readFileSync("src/components/admin/AdminWorkspace.tsx","utf8");
 assert.ok(ui.includes('Source de facturation non connectée'));
 assert.ok(!ui.includes('[["user_id","Compte"'));
 assert.ok(!ui.includes('[["plan_version_id","Version plan"'));
 assert.ok(!ui.includes('Object.entries(detail)'));
 assert.ok(ui.includes('Bénéfices métier'));
 assert.ok(ui.includes('Version historique — bénéfices conservés'));
 assert.ok(ui.includes('section === "analytics" ? []'));
});
test("forward candidate fixes status at the canonical RPC source with no Founder data patch",()=>{
 const sql=readFileSync("docs/p6one-v18/candidates/P6ONE_V18_LOT3_PRODUCT_FORWARD_FIX_CANDIDATE.sql","utf8");
 for(const text of ["'auth_status'","'membership_status'","'platform_status'","count(*)=0 THEN NULL","ps.suspended_at IS NULL","u.banned_until>statement_timestamp()","p6one_admin.require_context(p_scope,p_tenant)"])assert.ok(sql.includes(text));
 const people=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION p6one_admin.people('),sql.indexOf('CREATE OR REPLACE FUNCTION p6one_admin.product_command('));
 assert.ok(!/UPDATE auth|UPDATE public\.profiles|INSERT INTO public\.platform_superadmins|INSERT INTO public\.organization_members|DROP /i.test(people));
 assert.ok(sql.includes('public.canonical_access_grants'));
 assert.ok(sql.includes("'delivery_state','READY_TO_SEND','email_sent',false"));
 assert.ok(sql.includes("v_user=auth.uid()"));
 assert.ok(sql.includes("Scope" ) || sql.includes("scope_id"));
});
test("forward-fix UI exposes only audited real actions and honest external states",()=>{
 const source=readFileSync("src/components/admin/AdminProductActions.tsx","utf8");
 for(const text of ["modify_profile","set_membership_role","suspend_membership","reactivate_membership","set_membership_modules","create_project_grant","revoke_project_grant","create_invitation","cancel_invitation","attach_resource","detach_resource","create_privacy_request","cancel_privacy_request","router.refresh()","crypto.randomUUID()","copy.deliveryNotice","P6ActionMenu"])assert.ok(source.includes(text),text);
 const identityCopy=readFileSync("src/components/admin/adminIdentityWorkspace.ts","utf8");
 assert.match(source,/adminIdentityCopy\(language\)/);
 assert.match(source,/\{copy.compare\}/);
 assert.match(identityCopy,/Aucun rapprochement par nom/);
 assert.match(identityCopy,/Names are never used for matching/);
 const invitationCopy=readFileSync("src/lib/admin/adminInvitationWorkspaceCopy.ts","utf8");
 assert.match(invitationCopy,/L’envoi d’e-mails n’est pas configuré/);
 assert.match(invitationCopy,/Email delivery is not configured/);
 assert.ok(!/service_role|resend\.|stripe|status:\s*["']sent["']/.test(source));
 const handler=readFileSync("src/lib/server/admin/commandHandler.ts","utf8");
 for(const table of ["organization_members","canonical_access_grants","admin_user_invitations","hr_employees","account_privacy_requests"])assert.ok(handler.includes(`from("${table}")`),table);
 assert.ok(handler.includes('rpc("p6_admin_people"'));
 assert.ok(handler.includes("verifyCommand"));
 const readModel=readFileSync("src/lib/server/admin/readModelCore.ts","utf8");
 assert.ok(readModel.includes('delivery_state:row.revoked_at ? "CANCELLED" : row.sent_at ? "SENT" : invitationWindow==="open" ? "READY_TO_SEND" : "UNAVAILABLE"'));
});
