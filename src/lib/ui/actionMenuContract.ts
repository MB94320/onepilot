export type ActionMenuCapability = Readonly<{
  hasHandler?: boolean;
  href?: string;
  unavailableReason?: string;
  allowUnavailable?: boolean;
}>;

export function isActionMenuItemVisible({
  hasHandler = false,
  href,
  unavailableReason,
  allowUnavailable = false,
}: ActionMenuCapability) {
  if (hasHandler) return true;
  if (typeof href === "string" && href.trim().length > 0) return true;
  return allowUnavailable && Boolean(unavailableReason?.trim());
}
