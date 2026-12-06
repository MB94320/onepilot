function providerError(error: unknown) {
  const value = error instanceof Error && error.cause ? error.cause : error;
  if (typeof value !== 'object' || value === null) return { code: '', message: '' };
  return {
    code: 'code' in value && typeof value.code === 'string' ? value.code : '',
    message: 'message' in value && typeof value.message === 'string' ? value.message : '',
  };
}

export function missingResourceColumn(error: unknown, column: string) {
  const { code, message } = providerError(error);
  return ['42703', 'PGRST204'].includes(code) && message.split(/[^a-zA-Z0-9_]+/).includes(column);
}

export function missingResourceRpc(error: unknown, name: string) {
  const { code, message } = providerError(error);
  return ['42883', 'PGRST202'].includes(code) && message.split(/[^a-zA-Z0-9_]+/).includes(name);
}

export function missingResourceCapacityRpc(error: unknown) {
  return missingResourceRpc(error, 'p6one_hr_capacity_absences');
}

/** A bounded retry for an explicitly optional column. Keep the normal
 * RLS-bound client, same filters and original error for all other failures. */
export async function readResourceColumns<T extends {error: unknown}, U extends {error: unknown}>(
  current: () => PromiseLike<T>, historical: () => PromiseLike<U>, optionalColumn: string,
) {
  const result = await current();
  if (!missingResourceColumn(result.error, optionalColumn)) return { result, historical: false } as const;
  return { result: await historical(), historical: true } as const;
}

export const capacityAbsencesUnavailable = 'Les absences applicables à la capacité ne sont pas disponibles sur ce schéma. La capacité nette et les écarts qui en dépendent restent non calculables.';
export const canonicalSkillRequirementsUnavailable = 'Les liens canoniques des besoins de compétences ne sont pas disponibles sur ce schéma. La couverture des besoins reste non calculable.';
