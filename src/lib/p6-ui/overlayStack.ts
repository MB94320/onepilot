/** React portals may be committed in a different DOM order after navigation/HMR.
 * Semantic nesting, not insertion order, determines the active drawer. */
export function p6TopDrawer<T extends {dataset:{p6DrawerDepth?:string}}>(drawers:readonly T[]):T|undefined{
 return drawers.reduce<T|undefined>((top,drawer)=>!top||Number(drawer.dataset.p6DrawerDepth??0)>=Number(top.dataset.p6DrawerDepth??0)?drawer:top,undefined);
}
export function p6OverlayPortalRoot(doc:Document){return doc.fullscreenElement||doc.querySelector('.project-visual-expanded')||doc.body;}
