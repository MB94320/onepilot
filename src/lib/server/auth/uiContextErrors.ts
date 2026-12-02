type AuthFailure = {status?: number; name?: string};
export function isAuthBackendUnavailable(error: AuthFailure) {
  return error.name === 'AuthRetryableFetchError' || error.status === 0 || error.status === 429 ||
    (typeof error.status === 'number' && error.status >= 500);
}

type ContextSource = 'auth' | 'founder' | 'membership' | 'organizations' | 'module-authorization' | 'admin-authorization' | 'tenant-entitlements';
export class UiContextUnavailable extends Error {
  readonly source: ContextSource;

  constructor(source: ContextSource) {
    super('UI_CONTEXT_UNAVAILABLE');
    this.name = 'UiContextUnavailable';
    this.source = source;
  }
}
