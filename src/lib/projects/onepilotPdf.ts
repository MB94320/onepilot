import { PDFDocument, StandardFonts, rgb, type PDFPage } from "pdf-lib";

export type PdfValue = string | number | boolean | null | undefined;
export type OnepilotPdfTable = { title: string; columns: string[]; rows: PdfValue[][]; columnWeights?: readonly number[] };
export type OnepilotPdfChart = { title: string; legend: string; kind?: "bar" | "donut" | "matrix" | "timeline" | "arrow"; values: { label: string; value: number }[] };
export type OnepilotPdfConfig = {
  brand?: "p6one";
  language?: "fr" | "en";
  compactTables?: boolean;
  hideKpiHeading?: boolean;
  logoBytes?: Uint8Array;
  title: string;
  subtitle: string;
  context: string;
  filters: Record<string, unknown>;
  generatedAt?: string;
  kpis: { label: string; value: PdfValue }[];
  tables: OnepilotPdfTable[];
  charts?: OnepilotPdfChart[];
  chapters?: { title: string; summary?: string[]; tables?: OnepilotPdfTable[]; charts?: OnepilotPdfChart[] }[];
};

/** Independent light A4 business document. No DOM capture, UI print or remote request. */
export async function buildOnepilotPdf(config: OnepilotPdfConfig): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(.09,.14,.23), muted = rgb(.34,.40,.49), indigo = rgb(.27,.25,.70);
  const semantic = [rgb(.06,.64,.46),rgb(.96,.62,.04),rgb(.88,.16,.29),rgb(.27,.25,.70),rgb(.05,.65,.91)];
  let logo: Awaited<ReturnType<typeof pdf.embedPng>> | null = null;
  if (config.logoBytes) logo=await pdf.embedPng(config.logoBytes);
  else if (typeof window !== "undefined") {
    try {
      const response = await fetch(config.brand === "p6one" ? "/brand/p6one-saas/logo-saas-light-transparent.png" : "/logo_Onepilot_texte.png");
      if (response.ok) logo = await pdf.embedPng(await response.arrayBuffer());
    } catch { /* The local vector/text fallback remains deterministic. */ }
  }
  pdf.setTitle(config.title); pdf.setAuthor(config.brand === "p6one" ? "P6ONE SaaS" : "ONEPILOT"); pdf.setCreator(config.brand === "p6one" ? "P6ONE SaaS - Document V1" : "ONEPILOT PDF Template V1");
  const generated = new Date(config.generatedAt || Date.now());
  pdf.setCreationDate(generated);
  if(config.generatedAt)pdf.setModificationDate(generated);
  const english = config.language === "en";
  const stamp = new Intl.DateTimeFormat(english?"en-GB":"fr-FR", {dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Paris"}).format(generated) + " (Paris)";
  const clean = (value: PdfValue) => String(value ?? "Non renseigné").replace(/[\u00a0\u202f]/g," ").replace(/[\u2010-\u2015\u2212]/g,"-").replace(/→/g," > ").replace(/\n/g," ");
  const wrap = (value: PdfValue, width: number, size = 9, font = regular) => {
    const lines: string[] = []; let line = "";
    for (const word of clean(value).split(/\s+/)) {
      font.encodeText(word); // Unsupported glyphs fail explicitly, never silently dropped.
      const candidate=line ? line+" "+word : word;
      if(font.widthOfTextAtSize(candidate,size)<=width) {line=candidate;continue;}
      if(line){lines.push(line);line="";}
      for(const char of word){
        if(line && font.widthOfTextAtSize(line+char,size)>width){lines.push(line);line="";}
        line+=char;
      }
    }
    lines.push(line); return lines;
  };
  let page!: PDFPage; let y = 0; let width = 595.28; let height = 841.89;
  const text = (value: PdfValue, x:number, top:number, size=9, strong=false) => page.drawText(clean(value),{x,y:top,size,font:strong?bold:regular,color:ink});
  const newPage = (landscape=false) => {
    width = landscape ? 841.89 : 595.28; height = landscape ? 595.28 : 841.89;
    page=pdf.addPage([width,height]);
    page.drawRectangle({x:0,y:height-7,width,height:7,color:indigo});
    if (logo) {
      const dimensions=logo.scaleToFit(122,28);
      page.drawImage(logo,{x:36,y:height-57,width:dimensions.width,height:dimensions.height});
    } else if (config.brand === "p6one") {
      text("P6ONE SaaS",36,height-40,16,true);
      text(english?"Document copy - no signature or distribution":"Copie documentaire - aucune signature ni diffusion",36,height-55,8);
    } else {
      page.drawRectangle({x:36,y:height-55,width:25,height:25,color:indigo});
      page.drawText("O",{x:42,y:height-49,size:12,font:bold,color:rgb(1,1,1)});
      text("ONEPILOT",68,height-40,16,true);
      text("Pilotage d'entreprise unifié",68,height-55,8);
    }
    text(stamp,width-215,height-40,8);
    page.drawLine({start:{x:36,y:height-66},end:{x:width-36,y:height-66},thickness:.5,color:rgb(.82,.85,.9)});
    y=height-90;
  };
  const ensure = (space:number, landscape=false) => { if(y-space<52)newPage(landscape); };
  const paragraph=(value:PdfValue,size=10,strong=false)=>{for(const line of wrap(value,width-72,size,strong?bold:regular)){ensure(size+6,width>600);text(line,36,y,size,strong);y-=size+5;}y-=7;};
  newPage(config.compactTables===true); paragraph(config.title,22,true); paragraph(config.subtitle,11); paragraph(config.context,10);
  paragraph(english?"Document references":config.brand==='p6one'?"Références du document":"Périmètre et filtres actifs",12,true);
  const filters=Object.entries(config.filters).filter(([,v])=>v!=null&&v!==""&&v!=="all"&&(!Array.isArray(v)||v.length));
  paragraph(filters.length?filters.map(([k,v])=>`${k} : ${Array.isArray(v)?v.join(", "):String(v)}`).join(" ; "):"Aucun filtre supplémentaire. Périmètre des données autorisées fourni par cette page.",9);
  if (!config.hideKpiHeading) paragraph(english?"Financial summary":config.brand==='p6one'?"Synthèse économique":"Indicateurs clés",12,true);
  for(const kpi of config.kpis)paragraph(`${kpi.label} : ${clean(kpi.value)}`,11);
  const content = (tables: OnepilotPdfTable[], charts: OnepilotPdfChart[]) => {
  for(const chart of charts) {
    newPage(); paragraph(chart.title,16,true); paragraph(`Légende : ${chart.legend}`,9);
    const maximum=Math.max(1,...chart.values.map(item=>Math.abs(item.value)));
    if(!chart.values.length)paragraph("Aucune donnée dans le périmètre filtré.");
    if(chart.kind === "donut" && chart.values.length){
      const item=chart.values[0], ratio=Math.max(0,Math.min(1,item.value/100));
      const cx=width/2, cy=y-125, radius=76, segments=40;
      for(let index=0;index<segments;index++){
        const angle=(Math.PI*2*index/segments)-Math.PI/2;
        page.drawCircle({x:cx+Math.cos(angle)*radius,y:cy+Math.sin(angle)*radius,size:6,color:index<Math.round(ratio*segments)?semantic[0]:rgb(.88,.90,.94)});
      }
      const percentage=`${new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(item.value)} %`;
      text(percentage,cx-bold.widthOfTextAtSize(percentage,20)/2,cy-7,20,true);
      const donutLabel=clean(item.label);
      text(donutLabel,cx-regular.widthOfTextAtSize(donutLabel,9)/2,cy-27,9);
      y=cy-115;
    } else if(chart.kind === "matrix"){
      const cell=46,startX=width/2-cell*3,startY=y-20;
      for(let impact=1;impact<=6;impact++)for(let probability=1;probability<=6;probability++){
        const score=impact*probability;
        page.drawRectangle({x:startX+(probability-1)*cell,y:startY-impact*cell,width:cell-1,height:cell-1,color:score>=18?semantic[2]:score>=8?semantic[1]:semantic[0],opacity:.78});
        text(String(score),startX+(probability-1)*cell+17,startY-impact*cell+17,8,true);
      }
      y=startY-cell*6-24;
      for(const item of chart.values.slice(0,12)) paragraph(`${item.label} : score ${item.value}`,9);
    } else if(chart.kind === "timeline"){
      const values=chart.values.slice(0,10),start=55,end=width-55,lineY=y-70;
      page.drawLine({start:{x:start,y:lineY},end:{x:end,y:lineY},thickness:4,color:rgb(.73,.78,.88)});
      page.drawLine({start:{x:end-12,y:lineY+7},end:{x:end,y:lineY},thickness:3,color:indigo});
      page.drawLine({start:{x:end-12,y:lineY-7},end:{x:end,y:lineY},thickness:3,color:indigo});
      values.forEach((item,index)=>{
        const x=values.length===1?(start+end)/2:start+(end-start)*index/(values.length-1);
        page.drawCircle({x,y:lineY,size:7,color:semantic[index%semantic.length]});
        const lines=wrap(`${item.label} (${item.value} %)`,Math.max(70,(end-start)/Math.max(1,values.length)),7);
        lines.slice(0,3).forEach((line,lineIndex)=>text(line,x-32,lineY+(index%2===0?18:-28)-lineIndex*9,7,index%2===0));
      });
      y=lineY-75;
    } else if(chart.kind === "arrow"){
      for(const [index,item] of chart.values.slice(0,8).entries()){
        ensure(58);
        page.drawRectangle({x:48,y:y-34,width:width-96,height:34,color:semantic[index%semantic.length],opacity:.16,borderColor:semantic[index%semantic.length],borderWidth:1});
        text(`${index+1}`,58,y-22,11,true);
        wrap(item.label,width-150,9).slice(0,2).forEach((line,lineIndex)=>text(line,84,y-18-lineIndex*11,9));
        y-=48;
        if(index<Math.min(chart.values.length,8)-1) page.drawLine({start:{x:width/2,y:y+13},end:{x:width/2,y:y+5},thickness:2,color:indigo});
      }
    } else for(const [index,item] of chart.values.entries()){
      ensure(54); for(const line of wrap(item.label,330,9)){ensure(20);text(line,36,y);y-=12;}
      const barWidth=Math.abs(item.value)/maximum*(width-160);
      page.drawRectangle({x:36,y:y-14,width:barWidth,height:10,color:item.value<0?rgb(.8,.18,.24):semantic[index%semantic.length]});
      text(new Intl.NumberFormat("fr-FR",{maximumFractionDigits:1}).format(item.value),width-108,y-13,9,true);y-=33;
    }
  }
  for(const table of tables) {
    if(!table.columns.length){newPage();paragraph(table.title,14,true);paragraph("Aucune donnée dans le périmètre filtré.");continue;}
    const weights = table.columnWeights;
    const hasWeights = weights?.length === table.columns.length && weights.every(weight=>Number.isFinite(weight)&&weight>0);
    // Without explicit widths, horizontal bands repeat the identifier.
    const bands:number[][]=[];
    if(hasWeights||table.columns.length<=6)bands.push(table.columns.map((_,i)=>i));
    else for(let offset=1;offset<table.columns.length;offset+=5)bands.push([0,...table.columns.slice(offset,offset+5).map((_,i)=>offset+i)]);
    for(let bandIndex=0;bandIndex<bands.length;bandIndex++) {
      const band=bands[bandIndex], landscape=config.compactTables===true||band.length>4;
      let widths: number[]=[]; let offsets: number[]=[];
      const heading=(continuation=false)=>{
        if(continuation||!config.compactTables||bands.length>1||y<150||width<600)newPage(landscape);else y-=12;
        paragraph(table.title+(bands.length>1?` - ${english?"columns":"colonnes"} ${bandIndex+1}/${bands.length}`:""),14,true);
        const ratios=hasWeights?band.map(i=>weights[i]):band.map(()=>1);
        const totalWeight=ratios.reduce((sum, ratio)=>sum+ratio,0);
        widths=ratios.map(ratio=>(width-72)*ratio/totalWeight);
        offsets=widths.map((_, index)=>widths.slice(0,index).reduce((sum, columnWidth)=>sum+columnWidth,0));
        const lines=band.map((i,c)=>wrap(table.columns[i],widths[c]-12,9,bold));
        const rowHeight=Math.max(...lines.map(x=>x.length))*12+14;
        page.drawRectangle({x:36,y:y-rowHeight+6,width:width-72,height:rowHeight,color:rgb(.93,.94,.99)});
        lines.forEach((cell,c)=>cell.forEach((line,l)=>text(line,42+offsets[c],y-6-l*12,9,true)));
        y-=rowHeight+2;
      };
      heading();
      if(!table.rows.length)paragraph("Aucune donnée dans le périmètre filtré.");
      for(const row of table.rows) {
        const lines=band.map((i,c)=>wrap(row[i],widths[c]-12));
        let cursor=0; const lineCount=Math.max(1,...lines.map(cell=>cell.length));
        while(cursor<lineCount){
          if(y-24<52)heading(true);
          const fit=Math.max(1,Math.floor((y-65)/12)); const count=Math.min(fit,lineCount-cursor); const rowHeight=count*12+12;
          lines.forEach((cell,c)=>cell.slice(cursor,cursor+count).forEach((line,l)=>{
            const numeric=config.brand==='p6one'&&/^-?\d[\d\s.,]*(?:\s*€)?$/.test(clean(row[band[c]]));
            const x=numeric?36+offsets[c]+widths[c]-6-regular.widthOfTextAtSize(clean(line),9):42+offsets[c];
            text(line,x,y-8-l*12);
          }));
          page.drawLine({start:{x:36,y:y-rowHeight+4},end:{x:width-36,y:y-rowHeight+4},thickness:.4,color:rgb(.86,.88,.92)});
          y-=rowHeight;cursor+=count;if(cursor<lineCount)heading(true);
        }
      }
    }
  }
  };
  content(config.tables, config.charts || []);
  for (const chapter of config.chapters || []) {
    if(config.brand==='p6one'){if(width>600)newPage();y-=18;ensure(90);}else newPage(); paragraph(chapter.title,18,true);
    for (const summary of chapter.summary || []) paragraph(summary);
    content(chapter.tables || [], chapter.charts || []);
  }
  const pages=pdf.getPages();
  pages.forEach((p,index)=>{
    const footer=`${config.brand === "p6one" ? "P6ONE SaaS" : "ONEPILOT"} - ${index+1} / ${pages.length}`;
    p.drawText(footer,{x:36,y:25,size:8,font:regular,color:muted});
    const context=wrap(config.context,p.getWidth()-220,7)[0];
    p.drawText(context,{x:160,y:25,size:7,font:regular,color:muted});
  });
  return pdf.save();
}

export async function downloadOnepilotPdf(config: OnepilotPdfConfig, fileName: string, signal?: AbortSignal) {
  if(signal?.aborted)return;
  const bytes=await buildOnepilotPdf(config);
  if(signal?.aborted)return;
  const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/pdf"}));
  const link=document.createElement("a");link.href=url;
  link.download=fileName.replace(/[<>:"/\\|?*]/g,"-").replace(/(?:\.pdf)+$/i,"")+".pdf";
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
