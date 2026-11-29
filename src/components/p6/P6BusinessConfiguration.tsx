'use client';
import {useState} from 'react';
import {GateTemplates,evaluateGate,gateDecisionLabel,type GateCriterion} from '@/lib/business/gates';
import {P6Drawer,P6ActionMenu,P6Button} from './P6Primitives';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {P6DataTable} from './P6DataTable';
import {P6BusinessForm} from './P6BusinessForm';
import {P6OverflowList} from './P6OverflowList';
export type NumberPolicy={entity:string;prefix:string;padding:number;reset:'ANNUAL'|'NEVER';started:boolean};
export type BusinessTemplate={id:string;kind:string;version:number;title:string;criteria:GateCriterion[];go_threshold:number;conditional_threshold:number;allow_waiver:boolean};
export type BusinessConfiguration={numbering:NumberPolicy[];canPublishTemplate:boolean;numberingVersion?:'ANNUAL_3'};
type Command=(operation:string,target:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;
const names:Record<string,string>={opportunity:'Opportunités',project:'Projets',quote:'Offres / devis',order:'Commandes',contract:'Contrats',document:'Documents',deliverable:'Livrables',risk:'Risques',audit:'Audits',ncr:'Non-conformités',capa:'Actions correctives'};
const input=`${goldenInputClassName} mt-1 w-full`;
const Required=()=> <span className="text-rose-600 dark:text-rose-400"> *</span>;
export function P6BusinessConfiguration({configuration,templates,command,onClose}:{configuration:BusinessConfiguration;templates:BusinessTemplate[];command:Command;onClose:()=>void}){
 const canonicalNumbering=configuration.numberingVersion==='ANNUAL_3';
 const [policy,setPolicy]=useState<NumberPolicy|null>(null),[template,setTemplate]=useState<BusinessTemplate|null>(null),[reason,setReason]=useState('');
 const [prefix,setPrefix]=useState(''),[padding,setPadding]=useState('6'),[reset,setReset]=useState<'ANNUAL'|'NEVER'>('ANNUAL');
 const [title,setTitle]=useState(''),[go,setGo]=useState('80'),[conditional,setConditional]=useState('60'),[allowWaiver,setAllowWaiver]=useState(false),[criteria,setCriteria]=useState<GateCriterion[]>([]);
 function editNumber(p:NumberPolicy){setPolicy(p);setPrefix(p.prefix);setPadding(String(p.padding));setReset(p.reset);setReason('');}
 function editTemplate(t:BusinessTemplate){setTemplate(t);setTitle(t.title);setGo(String(t.go_threshold));setConditional(String(t.conditional_threshold));setAllowWaiver(t.allow_waiver);setCriteria(t.criteria.map(c=>({...c})));setReason('');}
 const dirty=Boolean(reason.trim())||(policy?prefix!==policy.prefix||(!canonicalNumbering&&(padding!==String(policy.padding)||reset!==policy.reset)):template?title!==template.title||go!==String(template.go_threshold)||conditional!==String(template.conditional_threshold)||allowWaiver!==template.allow_waiver||JSON.stringify(criteria)!==JSON.stringify(template.criteria):false);
 let templateValid=Boolean(title.trim()&&reason.trim()&&criteria.every(c=>c.label.trim()&&c.category.trim()));try{evaluateGate(criteria,[],{go:Number(go),conditional:Number(conditional),allowWaiver});}catch{templateValid=false;}
 const latest=templates.filter(t=>!templates.some(other=>other.kind===t.kind&&other.version>t.version));
 return <P6Drawer size="large" expandable title={policy?'Règle de numérotation':template?'Publier une nouvelle version':'Configuration métier'} subtitle="Organisation active · paramètres audités" onClose={onClose}>
 {!policy&&!template?<div className="space-y-6">
 <p className="text-sm">{canonicalNumbering?'Les nouvelles références utilisent un compteur annuel de 001 à 999 par type et organisation. Leur ancien format reste visible sur les références déjà émises.':'Une numérotation utilisée est figée.'} Publier un modèle ne modifie aucune revue existante.</p>
 <P6DataTable label="Numérotation" rows={configuration.numbering.map(p=>({...p,id:p.entity}))} exportConfig={{fileName:'p6one-numbering'}} columns={[
 {key:'entity',label:'Objet',value:p=>names[p.entity]??p.entity,filter:{kind:'text'}},{key:'pattern',label:'Format',value:p=>canonicalNumbering&&p.reset==='NEVER'?'En attente d’arbitrage':`${p.prefix}-AAAA-${canonicalNumbering?'NNN':'0'.repeat(p.padding)}`},{key:'reset',label:'Compteur',value:p=>p.reset==='ANNUAL'?'Annuel':canonicalNumbering?'Ancien compteur continu':'Continu'},{key:'started',label:'État',value:p=>p.started?'Utilisée · figée':'Configurable'},
 ]} actions={p=>p.started?null:<P6ActionMenu label={names[p.entity]??p.entity} onEdit={()=>editNumber(p)}/>}/>
 <P6DataTable label="Modèles de revue — dernière version" rows={latest} exportConfig={{fileName:'p6one-review-templates'}} columns={[
 {key:'kind',label:'Revue',value:t=>GateTemplates.find(g=>g.kind===t.kind)?.title??t.title,filter:{kind:'text'}},{key:'version',label:'Version',value:t=>t.version},{key:'thresholds',label:'Seuils',value:t=>`${t.go_threshold} % ${gateDecisionLabel(t.kind,'GO')} · ${t.conditional_threshold} % ${gateDecisionLabel(t.kind,'CONDITIONAL_GO')}`},{key:'criteria',label:'Critères',value:t=>t.criteria.length,render:t=><P6OverflowList title="Critères du modèle" items={t.criteria.map(c=>({id:c.key,label:c.label}))}/>},
 ]} actions={t=>configuration.canPublishTemplate?<P6ActionMenu label={t.title} onEdit={()=>editTemplate(t)}/>:null}/>
 {!configuration.canPublishTemplate&&<p className="text-xs">La publication globale des modèles est réservée au Founder plateforme. Votre organisation peut consulter les versions applicables.</p>}
 </div>:<P6BusinessForm dirty={dirty} valid={policy?Boolean(reason.trim()&&/^[A-Z0-9_]{2,12}$/.test(prefix)&&(canonicalNumbering||(/^\d+$/.test(padding)&&Number(padding)>=6&&Number(padding)<=12))):templateValid} onCancel={()=>{setPolicy(null);setTemplate(null);}} onSave={async()=>{
 if(policy)await command('CONFIGURE_NUMBERING',null,{entity:policy.entity,prefix,padding:canonicalNumbering?3:Number(padding),reset:canonicalNumbering?'ANNUAL':reset},reason);
 else if(template)await command('PUBLISH_GATE_TEMPLATE',null,{kind:template.kind,title,go:Number(go),conditional:Number(conditional),allowWaiver,criteria},reason);
 setPolicy(null);setTemplate(null);
 }}>
 {policy?<>
 <label className="block text-sm">Préfixe<Required/><input required value={prefix} onChange={e=>setPrefix(e.target.value.toUpperCase())} className={input}/><span className="text-xs">2 à 12 lettres, chiffres ou tirets bas. Aucune référence déjà attribuée ne sera réécrite.</span></label>
 {canonicalNumbering?<p className="text-sm">Format annuel : {prefix || 'TYPE'}-AAAA-NNN. Après 999, le serveur refuse toute nouvelle référence pour ce type et cette année.</p>:<>
 <label className="block text-sm">Nombre minimal de chiffres<Required/><input required type="number" min={6} max={12} value={padding} onChange={e=>setPadding(e.target.value)} className={input}/></label>
 <label className="block text-sm">Remise à zéro<select value={reset} onChange={e=>setReset(e.target.value as 'ANNUAL'|'NEVER')} className={input}><option value="ANNUAL">Annuelle</option><option value="NEVER">Jamais · compteur continu</option></select></label>
 </>}
 </>:<>
 <p className="text-sm">Nouvelle version de {template?.title}. Les décisions et critères des versions antérieures restent intacts.</p>
 <label className="block text-sm">Nom du modèle<Required/><input required value={title} onChange={e=>setTitle(e.target.value)} className={input}/></label>
 <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Seuil {gateDecisionLabel(template?.kind,'GO')} (%)<Required/><input required type="number" min={1} max={100} value={go} onChange={e=>setGo(e.target.value)} className={input}/></label><label className="text-sm">Seuil {gateDecisionLabel(template?.kind,'CONDITIONAL_GO')} (%)<Required/><input required type="number" min={0} max={99} value={conditional} onChange={e=>setConditional(e.target.value)} className={input}/></label></div>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={allowWaiver} onChange={e=>setAllowWaiver(e.target.checked)}/>Autoriser les dérogations explicites et motivées</label>
 <div className="space-y-3">{criteria.map((c,index)=><fieldset key={c.key} className="rounded-lg border p-3 [border-color:var(--p6-table-border)]"><legend className="px-1 text-xs">Critère {index+1}</legend><label className="text-sm">Libellé<Required/><input required value={c.label} onChange={e=>setCriteria(criteria.map((item,i)=>i===index?{...item,label:e.target.value}:item))} className={input}/></label><label className="block text-sm">Attendu du critère<Required/><input required value={c.category} onChange={e=>setCriteria(criteria.map((item,i)=>i===index?{...item,category:e.target.value}:item))} className={input}/><span className="text-xs">Décrivez le résultat attendu ; il ne s’agit pas d’une catégorie de classement.</span></label><label className="block text-sm">Poids (%)<Required/><input required type="number" min={1} max={100} value={c.weight} onChange={e=>setCriteria(criteria.map((item,i)=>i===index?{...item,weight:Number(e.target.value)}:item))} className={input}/></label><div className="mt-2 flex flex-wrap gap-3">{(['mandatory','critical','evidenceRequired'] as const).map(key=><label key={key} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={Boolean(c[key])} onChange={e=>setCriteria(criteria.map((item,i)=>i===index?{...item,[key]:e.target.checked}:item))}/>{{mandatory:'Obligatoire',critical:'Critique',evidenceRequired:'Preuve requise'}[key]}</label>)}</div><P6Button variant="secondary" onClick={()=>setCriteria(criteria.filter((_,i)=>i!==index))}>Retirer le critère {index+1}</P6Button></fieldset>)}</div>
 <P6Button variant="secondary" onClick={()=>setCriteria([...criteria,{key:crypto.randomUUID(),label:'',category:'',weight:1,mandatory:false,critical:false,evidenceRequired:false}])}>Ajouter un critère</P6Button>
 <p role="status" className="text-xs">Total des poids : {criteria.reduce((sum,c)=>sum+c.weight,0)} %. Le total doit être 100 % et le seuil favorable doit dépasser le seuil conditionnel.</p>
 </>}
 <label className="block text-sm">Motif<Required/><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs">Conservé dans l’audit de configuration.</span></label>
 </P6BusinessForm>}
 </P6Drawer>;
}
