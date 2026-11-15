import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { authLinkError, getAuthEntryCopy } from "../../src/components/auth/authEntryCopy.ts";

const repo = (path: string) => new URL(`../../${path}`, import.meta.url);
const require = createRequire(import.meta.url);
const golden = { goldenButtonClassName: "button", goldenInputClassName: "input", goldenPrimaryButtonClassName: "primary", goldenSecondaryButtonClassName: "secondary" };
const noRequest = () => { throw Error("Rendering must not call the provider"); };

function renderComponent(file: string, language: "FR" | "EN", options: {
  state?: unknown[];
  props?: Record<string, unknown>;
  dark?: boolean;
  search?: string;
} = {}) {
  let stateIndex = 0;
  const ReactFixture = { ...React, useState: (initial: unknown) => {
    const current = options.state && stateIndex in options.state ? options.state[stateIndex] : initial;
    stateIndex++;
    return [current, noRequest];
  } };
  const dependencies: Record<string, unknown> = {
    react: ReactFixture,
    "next/link": { default: ({ href, children }: React.PropsWithChildren<{href: string}>) => React.createElement("a", { href }, children) },
    "next/navigation": { useRouter: () => ({}), useSearchParams: () => new URLSearchParams(options.search) },
    "@/components/auth/AuthBrandFrame": { default: ({ title, subtitle, children }: React.PropsWithChildren<{title: string; subtitle: string}>) =>
      React.createElement("main", null, React.createElement("h1", null, title), React.createElement("p", null, subtitle), children) },
    "@/components/auth/MfaChallengeForm": { default: () => null },
    "@/components/branding/BrandMark": { default: () => null },
    "@/components/golden/GoldenPage": golden,
    "@/components/p6/p6SelectorLanguage": { useP6SelectorLanguage: () => language },
    "@/config/translations": { LANGUAGE_CHANGE_EVENT: "onepilot-language-change", LANGUAGE_STORAGE_KEY: "onepilot.language" },
    "@/lib/AuthContext": { useAuth: () => ({ login: noRequest }) },
    "@/lib/supabase/client": { createClient: noRequest },
    "@/lib/useThemePreference": { useThemePreference: () => [options.dark ? "dark" : "light", noRequest] },
    "@/lib/ui/demoEnvironment": { demoCookieOptions: () => null },
    "@/components/auth/authEntryCopy": { getAuthEntryCopy },
    "./authEntryCopy": { authLinkError, getAuthEntryCopy },
  };
  const output = ts.transpileModule(readFileSync(repo(file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports: { default?: React.ComponentType<Record<string, unknown>> } = {};
  new Function("require", "exports", output)((name: string) => dependencies[name] ?? require(name), exports);
  assert.ok(exports.default);
  return renderToStaticMarkup(React.createElement(exports.default, options.props ?? {}));
}

test("the real auth frame displays one locale, accessible choices, and translated link failures", () => {
  for (const language of ["FR", "EN"] as const) {
    const labels = getAuthEntryCopy(language).frame;
    const html = renderComponent("src/components/auth/AuthBrandFrame.tsx", language, {
      props: {title: "P6ONE", subtitle: "P6ONE", showLinkFeedback: true},
      dark: true, search: "error=invalid_link",
    });
    assert.ok(html.includes(labels.tagline) || language === "FR" && html.includes("à la performance."));
    assert.ok(html.includes(labels.description));
    assert.ok(html.includes(labels.language) || language === "FR" && html.includes("Langue de l’interface"));
    assert.ok(html.includes(labels.light));
    assert.ok(html.includes(labels.invalid_link));
    assert.match(html, /lang="fr"[^>]+aria-pressed="(true|false)"/);
    assert.match(html, /lang="en"[^>]+aria-pressed="(true|false)"/);
    assert.doesNotMatch(html, language === "FR" ? /Six business domains|Interface language/ : /domaines métier|Activer le thème/);
  }
  assert.equal(authLinkError(["session_required"]), "session_required");
  assert.equal(authLinkError(["invalid_link","session_required"]), null);
  assert.equal(authLinkError(["constructor"]), null);
  assert.equal(authLinkError(["<script>"]), null);
});

test("the real sign-in, TOTP, forgotten password and reset forms render their localized states", () => {
  for (const language of ["FR", "EN"] as const) {
    const copy = getAuthEntryCopy(language);
    const login = renderComponent("src/app/login/page.tsx", language, {
      state: ["", "", false, false, "invalidCredentials", null, ""],
    });
    assert.ok(login.includes(copy.login.title));
    assert.ok(login.includes(copy.login.errors.invalidCredentials));
    assert.ok(login.includes(copy.login.forgot));
    assert.match(login, /method="post"/);
    const missingFactor = renderComponent("src/app/login/page.tsx", language, {
      state: ["", "", false, false, "unavailableFactor", null, ""],
    });
    assert.match(missingFactor, /href="\/auth\/recovery"/);
    const mfa = renderComponent("src/components/auth/MfaChallengeForm.tsx", language, {
      props: { code: "", loading: false, error: copy.login.errors.invalidCode },
    });
    assert.ok(mfa.includes(copy.mfa.submit));
    assert.match(mfa, /aria-describedby="mfa-instruction mfa-help login-mfa-error"/);
    assert.match(mfa, /autoComplete="one-time-code"/);
    const forgot = renderComponent("src/app/forgot-password/page.tsx", language, { state: ["", false, "unavailable"] });
    assert.ok(forgot.includes(copy.forgot.unavailable));
    assert.ok(forgot.includes(copy.forgot.back));
    const sent = renderComponent("src/app/forgot-password/page.tsx", language, { state: ["", false, "sent"] });
    assert.ok(sent.includes(copy.forgot.sent));
    const reset = renderComponent("src/components/auth/ResetPasswordForm.tsx", language, { state: ["", "", false, "mismatch", false] });
    assert.ok(reset.includes(copy.reset.errors.mismatch));
    assert.match(reset, /aria-invalid="true" aria-describedby="reset-error"/);
    assert.match(reset, /method="post"/);
    const confirmed = renderComponent("src/components/auth/ResetPasswordForm.tsx", language, { state: ["", "", false, null, true] });
    assert.ok(confirmed.includes(copy.reset.back));
    assert.doesNotMatch(confirmed, /ONEPILOT/);
  }
});
