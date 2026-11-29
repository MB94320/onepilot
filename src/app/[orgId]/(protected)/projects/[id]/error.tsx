"use client";

import { P6RouteReadFailure } from "@/components/p6/P6RouteReadFailure";

export default function ProjectError({ unstable_retry }: { unstable_retry: () => void }) {
  return <P6RouteReadFailure route="project" retry={unstable_retry} />;
}
