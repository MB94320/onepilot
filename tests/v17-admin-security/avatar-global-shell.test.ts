import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("avatar source is keyed by authenticated identity and avatar path", () => {
  const source = read("src/lib/auth/useAccountAvatar.ts");
  assert.match(source, /user\?\.id/);
  assert.match(source, /user_metadata\?\.avatar_path/);
  assert.match(source, /fetch\("\/api\/account\/avatar", \{ cache: "no-store" \}\)/);
});

test("Profile and global shell share the same avatar resolver", () => {
  assert.match(read("src/components/profile/ProfileFoundationPage.tsx"), /useAccountAvatar\(rawUser\)/);
  assert.match(read("src/components/layout/Topbar.tsx"), /useAccountAvatar\(auth\.rawUser\)/);
});

test("header button and account menu render the canonical avatar component", () => {
  const topbar = read("src/components/layout/Topbar.tsx");
  assert.equal((topbar.match(/<AccountAvatar/g) || []).length, 2);
  assert.match(topbar, /size=\{28\}/);
  assert.match(topbar, /size=\{48\}/);
});

test("upload, replacement and removal refresh auth metadata without logout", () => {
  const profile = read("src/components/profile/ProfileFoundationPage.tsx");
  assert.equal((profile.match(/await refreshUser\(\)/g) || []).length >= 3, true);
  assert.match(profile, /method: "POST"/);
  assert.match(profile, /method: "DELETE"/);
  assert.doesNotMatch(profile, /signOut|location\.reload/);
});

test("missing or broken image falls back to account initials", () => {
  const avatar = read("src/components/profile/AccountAvatar.tsx");
  assert.match(avatar, /failedUrl !== avatarUrl/);
  assert.match(avatar, /onError=\{\(\) => setFailedUrl\(avatarUrl\)\}/);
  assert.match(avatar, /getAccountInitials\(fullName\)/);
});
