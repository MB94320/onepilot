import {assistantWorkspaceDefaults} from './assistantTopics.ts';

export const pulseWorkspaceDefaults = {
  ...assistantWorkspaceDefaults, assistant_review: '', assistant_document_search: '', assistant_project_read: '',
};

export function ambiguousPulseParameters(search: Pick<URLSearchParams, 'getAll'>) {
  return Object.keys(pulseWorkspaceDefaults).filter(key => search.getAll(key).length > 1);
}

export function pulseDraftContextKey(input: {
  tenant: string | undefined;
  domain: string | undefined;
  intent: string | undefined;
  project: string;
  document: string;
  resource: string;
  absenceFrom: string;
  absenceTo: string;
  invalid: boolean;
}) {
  return JSON.stringify([
    input.tenant, input.domain, input.intent, input.project, input.document, input.resource,
    input.absenceFrom, input.absenceTo, input.invalid,
  ]);
}

export function pulseProjectReadFailure(status: number) {
  return status === 401 ? 'PROJECT_AUTH'
    : status === 403 ? 'PROJECT_DENIED'
    : status === 404 ? 'PROJECT_NOT_FOUND'
    : 'PROJECT_SOURCES_UNAVAILABLE';
}
