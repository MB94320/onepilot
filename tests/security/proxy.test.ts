import assert from "node:assert/strict";
import test from "node:test";
import { decideProxyAccess, PROXY_MATCHER, refreshProxySession, shouldProxyPath } from "../../src/lib/server/proxy/accessPolicy.ts";

test("la route publique et le login restent publics", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/", search: "", authenticated: false }), { kind: "next" });
  assert.deepEqual(decideProxyAccess({ pathname: "/login", search: "", authenticated: false }), { kind: "next" });
});

test("un utilisateur connecté quittant login passe par la sélection tenant", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/login", search: "", authenticated: true }), { kind: "redirect_organization_selection" });
});

test("logout est idempotent et atteint son Route Handler", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/logout", search: "", authenticated: false }), { kind: "next" });
});

test("une route protégée sans session redirige sans perdre le chemin", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/tenant-a/projects", search: "?tab=risques", authenticated: false }), {
    kind: "redirect_login", nextPath: "/tenant-a/projects?tab=risques",
  });
});

test("une route organisation avec session passe la barrière de session", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/tenant-a/projects", search: "", authenticated: true }), { kind: "next" });
});

test("une API non authentifiée reçoit 401 au lieu d’une redirection HTML", () => {
  assert.deepEqual(decideProxyAccess({ pathname: "/api/private", search: "", authenticated: false }), { kind: "api_unauthorized" });
});

test("le refresh de session appelle la vérification serveur", async () => {
  let calls = 0;
  const authenticated = await refreshProxySession(async () => { calls += 1; return { userId: "user-a" }; });
  assert.equal(authenticated, true);
  assert.equal(calls, 1);
});

test("le matcher exclut les assets statiques mais couvre pages et API", () => {
  assert.match(PROXY_MATCHER, /_next\/static/);
  assert.equal(shouldProxyPath("/tenant-a/dashboard"), true);
  assert.equal(shouldProxyPath("/api/private"), true);
  assert.equal(shouldProxyPath("/_next/static/chunk.js"), false);
  assert.equal(shouldProxyPath("/logo.png"), false);
});
