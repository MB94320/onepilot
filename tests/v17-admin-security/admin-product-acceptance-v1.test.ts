import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const sql = readFileSync(join(root, "supabase/migrations/20260920000120_admin_product_acceptance_v1.sql"), "utf8");
const account = readFileSync(join(root, "src/components/profile/AccountSubscriptionPage.tsx"), "utf8");
const admin = readFileSync(join(root, "src/components/admin/AdminSaasControlPlane.tsx"), "utf8");
const users = readFileSync(join(root, "src/components/admin/AdminUsersPage.tsx"), "utf8");
const privacy = readFileSync(join(root, "src/components/profile/AccountPrivacyPage.tsx"), "utf8");
const privacyCopy = readFileSync(join(root, "src/components/profile/accountPrivacyCopy.ts"), "utf8");
const pricingForwardFix = readFileSync(join(root, "supabase/migrations/20260925000140_admin_pricing_experience_forward_fix.sql"), "utf8");

test("commercial catalogue is canonical, versioned and excludes QA fixtures", () => {
  for (const code of ["solo", "pro", "business-360", "enterprise"]) assert.match(sql, new RegExp(`'${code}'`));
  assert.match(sql, /14\.90::numeric/);
  assert.match(sql, /24\.90::numeric/);
  assert.match(sql, /39\.90::numeric/);
  assert.match(sql, /trial_days[\s\S]*15/);
  assert.match(sql, /is_qa_only/);
  assert.match(sql, /WHERE auth\.uid\(\) IS NOT NULL AND p\.status='active' AND p\.is_public AND NOT p\.is_qa_only/);
  assert.match(sql, /name='OnePilot Demo'/);
  assert.match(sql, /SELECT demo_org,'business-360',demo_version/);
  assert.match(sql, /demo_current IS NULL OR demo_current_is_qa/);
});

test("tenant subscription lifecycle is server authorized, versioned and audited", () => {
  assert.match(sql, /operate_tenant_subscription/);
  assert.match(sql, /SUBSCRIPTION_OPERATION_FORBIDDEN/);
  assert.match(sql, /CHANGE_PLAN/);
  assert.match(sql, /CHANGE_CYCLE/);
  assert.match(sql, /CANCEL_AT_PERIOD_END/);
  assert.match(sql, /REACTIVATE/);
  assert.match(sql, /UPDATE public\.platform_subscriptions SET is_current=false/);
  assert.match(sql, /authorization_audit_logs/);
});

test("Profile subscription controls are real except Stripe-only boundaries", () => {
  assert.match(account, /client\.rpc\.bind\(client\)/);
  assert.doesNotMatch(account, /const rpc = client\.rpc as unknown/);
  assert.match(account, /operate_tenant_subscription/);
  assert.match(account, /Voir les offres/);
  assert.match(account, /Changer de plan/);
  assert.match(account, /Résilier à l’échéance/);
  assert.match(account, /Réactiver/);
  assert.match(account, /Facturation Stripe non connectée/);
  assert.doesNotMatch(account, /\["Voir les offres","Changer de plan"[\s\S]*disabled/);
  assert.match(account, /Comparer les offres/);
  assert.match(account, /Périodicité du catalogue/);
  assert.match(account, /2 mois offerts/);
  assert.match(account, /catalogCycle/);
  assert.match(account, /Prix annuel/);
  assert.match(account, /minimumFractionDigits: 2/);
  assert.match(account, /Prix mensuel/);
  assert.match(account, /Gestion de projets/);
  assert.match(account, /Rôles & permissions avancés/);
  assert.match(account, /Support & intégrations/);
  assert.match(account, /Bénéfices principaux/);
  assert.match(account, /Quotas et limites/);
  assert.match(account, /item\.featured[\s\S]*Recommandé/);
  assert.match(account, /item\.quote_only \? "Sur devis" : price == null \? unavailable/);
  assert.match(account, /fetchCanonicalSubscription/);
  assert.match(account, /item\.code === canonicalSubscription\?\.planCode/);
});

test("pricing forward fix highlights canonical Pro without overwriting history", () => {
  assert.match(pricingForwardFix, /'pro', 'Pro'/);
  assert.match(pricingForwardFix, /24\.90::numeric/);
  assert.match(pricingForwardFix, /true, true, 20/);
  assert.match(pricingForwardFix, /UPDATE public\.platform_plan_versions[\s\S]*effective_to = statement_timestamp\(\)/);
  assert.match(pricingForwardFix, /platform_plan_version_created/);
  assert.match(pricingForwardFix, /Tout Solo, avec collaboration et multi-projets/);
  assert.match(pricingForwardFix, /Tout Pro, avec gestion d’équipes et pilotage transverse/);
  assert.match(pricingForwardFix, /Configuration, intégrations et options selon étude/);
  assert.doesNotMatch(pricingForwardFix, /DELETE|DROP TABLE|TRUNCATE/i);
});

test("Founder subscriptions keep core data visible before optional catalogue metadata exists", () => {
  assert.match(admin, /corePlans/);
  assert.match(admin, /catalogPlans\.error \? \[\]/);
  assert.match(admin, /catalogAvailable: !catalogPlans\.error/);
  assert.match(admin, /les mutations sont masquées pour éviter tout faux succès/);
});

test("Founder plan editor handles catalogue, QA, quote and benefits", () => {
  assert.match(admin, /manage_platform_plan_v2/);
  assert.match(admin, /Fixture QA uniquement/);
  assert.match(admin, /Visible dans le catalogue/);
  assert.match(admin, /Bénéfices principaux/);
  assert.match(admin, /Catalogue commercial P6ONE/);
  assert.match(admin, /minimumFractionDigits: 2/);
  assert.match(admin, /Répartition par offre/);
  assert.match(admin, /Utilisation des sièges/);
});

test("sessions and immutable audit do not expose generic edit/archive actions", () => {
  assert.match(users, /label="Sessions et activité Auth"[\s\S]*onView=\{\(\) => setSelectedSession\(row\)\}/);
  assert.match(users, /label="Journal d’audit tenant"[\s\S]*showUnavailableStandardActions=\{false\}/);
  assert.match(users, /Copier l’identifiant/);
  assert.match(users, /auditBusinessLabel/);
});

test("security posture is distinct from alerts and immutable audit", () => {
  assert.match(users, /data-admin-security-posture/);
  assert.match(users, /Identités & authentification/);
  assert.match(users, /Accès & permissions/);
  assert.match(users, /Recommandations calculées/);
  assert.match(users, /Ouvrir Sessions/);
  assert.match(users, /Ouvrir Alertes/);
  assert.match(users, /Ouvrir Audit/);
  assert.match(users, /mfaEnabled/);
  assert.match(users, /mfaDisabled/);
  assert.match(users, /mfaUnknown/);
});

test("privacy workflow exposes retention policy without automatic purge", () => {
  assert.match(sql, /privacy_retention_policies/);
  assert.match(sql, /no automatic purge is performed/i);
  assert.match(privacy, /title=\{copy.retention\}/);
  assert.match(privacy, /copy.submitted/);
  assert.match(privacyCopy, /Politique de conservation/);
  assert.match(privacyCopy, /Aucune suppression automatique/);
  assert.match(admin, /Politiques de conservation/);
  assert.match(admin, /manage_privacy_retention_policy/);
  assert.match(admin, /Ajouter une politique/);
  assert.match(admin, /Candidat à anonymisation/);
});
