/** Viewport bounds for the existing Golden fixed/portal menu pattern. */
export function columnFilterPosition(anchor: {left:number;top:number;bottom:number}, viewport: {width:number;height:number}, panelHeight:number) {
  const margin=8, gap=4;
  const width=Math.min(224,Math.max(0,viewport.width-2*margin));
  const below=Math.max(0,viewport.height-margin-anchor.bottom-gap);
  const above=Math.max(0,anchor.top-gap-margin);
  const opensBelow=panelHeight<=below || below>=above;
  const maxHeight=Math.min(Math.max(0,viewport.height-2*margin),opensBelow?below:above);
  const height=Math.min(panelHeight,maxHeight);
  return {left:Math.max(margin,Math.min(anchor.left,viewport.width-margin-width)),top:Math.max(margin,Math.min(viewport.height-margin-height,opensBelow?anchor.bottom+gap:anchor.top-gap-height)),width,maxHeight};
}
