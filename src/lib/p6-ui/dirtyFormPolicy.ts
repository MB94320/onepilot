export function canDiscardP6Form(dirty: boolean, busy: boolean, confirm: () => boolean): boolean {
  return !busy && (!dirty || confirm());
}
