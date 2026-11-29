function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function localApiOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || !isLoopback(url.hostname)
        || url.username || url.password || url.search || url.hash || url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function founderDemoLink(configuredOrigin: string | undefined, requestHost: string | null): string | undefined {
  if (requestHost !== "localhost:3000" || configuredOrigin !== "http://127.0.0.1:3084") return undefined;
  return `${configuredOrigin}/login`;
}

export function hasLocalDemoContext(frontendHostname: string, apiUrl?: string, configuredDemoUrl?: string) {
  if (!isLoopback(frontendHostname)) return false;
  const demoOrigin = localApiOrigin(configuredDemoUrl);
  return demoOrigin !== null && demoOrigin === localApiOrigin(apiUrl);
}

function isHttpsOrigin(value?: string): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.pathname === "/" &&
      !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function demoCookieOptions(apiUrl?: string, demoUrl?: string) {
  if (isHttpsOrigin(apiUrl) && isHttpsOrigin(demoUrl)) return {secure: true as const};
  const origin = localApiOrigin(apiUrl);
  if (origin !== localApiOrigin(demoUrl)) return undefined;
  if (origin === "http://127.0.0.1:56730") return {name: "p6one-demo360-v25-auth"};
  if (origin === "http://127.0.0.1:56830") return {name: "p6one-demo360-wave1-auth"};
  return undefined;
}
