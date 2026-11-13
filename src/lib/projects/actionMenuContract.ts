export type ProjectActionMenuContext = Readonly<{
  archived?: boolean;
  canEdit?: boolean;
  canChangeLifecycle?: boolean;
  canDelete?: boolean;
}>;

export function projectActionMenuLabels({ archived = false, canEdit = false, canChangeLifecycle = false, canDelete = false }: ProjectActionMenuContext) {
  return ["Voir", canEdit ? "Modifier" : null, canChangeLifecycle ? archived ? "Réactiver" : "Archiver" : null, canDelete ? "Supprimer" : null].filter((label): label is string => Boolean(label));
}
