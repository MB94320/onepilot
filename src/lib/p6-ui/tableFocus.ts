/** Keep the focused control visible between sticky table edges. This is scroll
 * positioning only, with no row selection, editing or permission behavior. */
export function tableFocusScrollDelta(left:number,right:number,visibleLeft:number,visibleRight:number){
 if(visibleRight<=visibleLeft)return 0;
 if(left<visibleLeft)return left-visibleLeft;
 if(right>visibleRight)return Math.min(left-visibleLeft,right-visibleRight);
 return 0;
}
