/** Layout only; no business score calculation. Keep two-line category labels readable. */
export function horizontalChartLayout(categories:number,availableHeight:number,expanded:boolean){
 const minimumRowHeight=32,normalRowHeight=40,axisHeight=46;
 const naturalHeight=Math.max(240,categories*normalRowHeight+axisHeight);
 const height=expanded?Math.max(categories*minimumRowHeight+axisHeight,availableHeight):naturalHeight;
 return {height,scrollRequired:expanded&&height>availableHeight,fontSize:expanded?11:12};
}
