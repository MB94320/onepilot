import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { FounderArtifactPublisher } from "./scripts/p6one-founder-artifact-read.cjs";

import { validatePreviewBackend } from "./src/lib/auth/previewBackend";
import { assertNetlifyDemoBuild, assertPrivateDemoConfiguration } from "./src/lib/server/auth/privateDemo";

validatePreviewBackend(process.env);
assertPrivateDemoConfiguration(process.env);

const nextConfig = (phase: string): NextConfig => {
  if (phase === PHASE_PRODUCTION_BUILD) assertNetlifyDemoBuild(process.env);
  const qaContainer=process.env.P6ONE_QA_CONTAINER==="1";
  const demoRevision = process.env.P6ONE_PUBLIC_RELEASE === "demo" && /^[a-f0-9]{40}$/.test(process.env.SOURCE_COMMIT ?? "")
    ? process.env.SOURCE_COMMIT : undefined;
  return {
    ...(qaContainer ? { output: "standalone" as const } : {}),
    ...(qaContainer || process.env.VERCEL_ENV === "preview" || process.env.P6ONE_PRIVATE_DEMO_MODE ? {
      async headers() {
        return [{ source: "/:path*", headers: [
          { key: "X-Robots-Tag", value: qaContainer || process.env.P6ONE_PRIVATE_DEMO_MODE ? "noindex, nofollow" : "noindex" },
          ...(demoRevision ? [{ key: "X-P6ONE-Release", value: demoRevision }] : []),
        ] }];
      },
    } : {}),
    // Dedicated local E2E instance: do not share the running product's dev cache.
    ...(process.env.P6ONE_DEMO_LOCAL === "1"
      ? {distDir:".next-demo360-v25", typescript:{tsconfigPath:"tsconfig.demo360.json"}}
      : process.env.P6ONE_RESOURCES_HR_QA === "1"
      ? {distDir:".next-resources-hr"}
      : process.env.P6ONE_FINAL_BUILD === "1"
      ? { distDir: ".next-business-final" }
      : process.env.P6ONE_LOCAL_QA === "1" ? { distDir: ".next-business-qa" }
      : phase === PHASE_DEVELOPMENT_SERVER && process.env.P6ONE_FOUNDER_DEV === "1"
      ? {
          distDir: ".next-founder-dev",
          webpack(config) {
            // The Windows Founder journal showed invalid blocks while restoring Webpack packs.
            config.cache = { type: "memory" };
            if (process.platform === "win32") {
              config.plugins.push(new FounderArtifactPublisher());
              config.output.compareBeforeEmit = false;
            }
            return config;
          },
        } : {}),
    // Local QA sessions stay separate from the real Founder session on localhost.
    allowedDevOrigins: ["127.0.0.1"],
  };
};

export default nextConfig;
