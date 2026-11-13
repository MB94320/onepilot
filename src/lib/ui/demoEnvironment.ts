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

export function hasLocalDemoContext(frontendHostname: string, apiUrl?: string, configuredDemoUrl?: string) {
  if (!isLoopback(frontendHostname)) return false;
  const demoOrigin = localApiOrigin(configuredDemoUrl);
  return demoOrigin !== null && demoOrigin === localApiOrigin(apiUrl);
}

export function demoCookieOptions(apiUrl?: string, demoUrl?: string) {
  const dedicatedApi = "http://127.0.0.1:56730";
  if (localApiOrigin(apiUrl) !== dedicatedApi || localApiOrigin(demoUrl) !== dedicatedApi) return undefined;
  return {name: "p6one-demo360-v25-auth"};
}
