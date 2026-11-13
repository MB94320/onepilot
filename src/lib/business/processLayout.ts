import {processGraph,type BusinessProcess,type ProcessNode} from './processes.ts';
export function wrapProcessText(text:string,limit=30){
 const words=text.trim().split(/\s+/).flatMap(word=>word.length>limit?word.match(new RegExp(`.{1,${limit}}`,'g'))??[word]:[word]);
 const lines:string[]=[];let line='';for(const word of words){if(line&&line.length+word.length+1>limit){lines.push(line);line=word;}else line=[line,word].filter(Boolean).join(' ');}if(line)lines.push(line);return lines;
}
export type LayoutNode=ProcessNode&{x:number;y:number;width:number;height:number;lines:string[]};
/** Stable vertical layout: labels determine geometry, return lanes lie outside phase boxes. */
export function layoutProcess(p:BusinessProcess){
 const graph=processGraph(p);let bottom=48;
 const nodes:LayoutNode[]=graph.nodes.filter(n=>n.id!=='lost').map(node=>{const event=node.shape==='event',gate=node.shape==='gate'||node.shape==='decision';const lines=wrapProcessText(node.label,event?18:gate?26:34);const height=event?Math.max(106,Math.ceil(Math.hypot(Math.max(...lines.map(l=>l.length))*8,lines.length*18))+32):gate?Math.max(126,lines.length*18+72):Math.max(84,lines.length*18+36);const y=bottom+height/2;bottom+=height+72;return {...node,x:420,y,width:event?height:gate?360:340,height,lines};});
 const lost=graph.nodes.find(n=>n.id==='lost');if(lost){const source=nodes.find(n=>n.id==='qualification-gate')??nodes[0];nodes.push({...lost,x:820,y:source.y+120,width:130,height:130,lines:wrapProcessText(lost.label,18)});}
 const byId=new Map(nodes.map(n=>[n.id,n]));const groups:LayoutNode[][]=[];for(const node of nodes.filter(n=>n.id!=='lost')){if(groups.at(-1)?.[0].phase===node.phase)groups.at(-1)!.push(node);else groups.push([node]);}const phases=groups.map(group=>{const first=group[0],last=group.at(-1)!;return {name:first.phase,x:210,y:first.y-first.height/2-28,width:420,height:last.y+last.height/2+18-(first.y-first.height/2-28)};});
 const edges=graph.edges.map((edge,i)=>{const from=byId.get(edge.from)!,to=byId.get(edge.to)!;const lane=edge.kind==='loop'?16+(i%5)*10:940+(i%2)*28;const adjacent=edge.kind==='forward'&&nodes.indexOf(to)===nodes.indexOf(from)+1;const path=adjacent?`M ${from.x} ${from.y+from.height/2} V ${to.y-to.height/2}`:edge.kind==='loop'?`M ${from.x-from.width/2} ${from.y} H ${lane} V ${to.y} H ${to.x-to.width/2}`:`M ${from.x+from.width/2} ${from.y} H ${lane} V ${to.y} H ${to.x+to.width/2}`;return {...edge,path,labelX:adjacent?from.x+12:edge.kind==='loop'?68:from.x+from.width/2+8,labelY:adjacent?(from.y+from.height/2+to.y-to.height/2)/2-7*(wrapProcessText(edge.label??'',19).length-1):from.y-12-14*(wrapProcessText(edge.label??'',19).length-1)};});
 return {nodes,edges,phases,width:1040,height:Math.max(bottom,...nodes.map(n=>n.y+n.height/2+24))};
}
