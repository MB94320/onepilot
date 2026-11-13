import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("email delivery is an explicit server capability and fails closed", () => {
  const edge = read("supabase/functions/admin-user-lifecycle/index.ts");
  assert.match(edge, /ADMIN_EMAIL_DELIVERY_ENABLED/);
  assert.match(edge, /capabilities:\s*\{[\s\S]*?emailDeliveryConfigured,[\s\S]*?updateUserProfile:\s*true/);
  assert.match(edge, /EMAIL_DELIVERY_NOT_CONFIGURED/);
  assert.ok(edge.indexOf("EMAIL_DELIVERY_NOT_CONFIGURED") < edge.indexOf("inviteUserByEmail"));
});

test("Admin UI keeps READY_TO_SEND honest when email delivery is unavailable", () => {
  const page = read("src/components/admin/AdminUsersPage.tsx");
  assert.match(page, /emailDeliveryConfigured/);
  assert.match(page, /Service d’envoi email non configuré/);
  assert.match(page, /aucun statut SENT ni compte Auth ne sera créé/);
  assert.match(page, /authAction\.operation !== "CANCEL_INVITATION"/);
});
