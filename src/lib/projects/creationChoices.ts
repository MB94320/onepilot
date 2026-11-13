/** Creation choices must include authorized empty projects, not only parents
 * represented by already existing dataset rows. Input remains tenant/RLS scoped.
 */
export function projectCreationChoices<T extends {archived_at?: unknown}>(projects:readonly T[]):T[]{
 return projects.filter(project=>!project.archived_at);
}
