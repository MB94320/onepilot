/** Presentation only: navigation permissions stay in the tenant/membership guards. */
export const sidebarPresentation = {
  widthClassName: 'w-56',
  desktopExpandedWidthClassName: 'lg:w-56',
  adminLabel: 'Admin',
} as const;

export function adminNavigationAccessibleLabel(organizationContext: boolean): string {
  return organizationContext ? 'Administration de l’organisation' : 'Administration plateforme';
}
