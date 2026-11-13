"use client";
import { P6SearchableSelect } from './P6SearchableSelect';
import { timezoneOptions } from '@/lib/p6-ui/timezones';
import { useState } from "react";
import { AlertTriangle, ArrowRight, LayoutGrid, List } from "lucide-react";
import { P6ActionMenu, P6Button, P6Drawer, P6EmptyState, P6Form, P6Help, P6KpiCard, P6KpiGroup, P6Loading, P6Modal, P6PageHeader, P6StatusBadge, P6Tabs } from "./P6Primitives";
import { P6DataTable } from "./P6DataTable";
import { goldenInputClassName } from "@/components/golden/GoldenPage";
import { StatusRegistry } from "@/lib/v18-core";
import { P6ScopeFilterPanel } from "./P6ScopeFilterPanel";
import { P6OverflowList } from "./P6OverflowList";
import { P6ReasonField } from "./P6ReasonField";
import BrandMark from "@/components/branding/BrandMark";
import { P6BusinessCatalogue } from './P6BusinessCatalogue';
import { P6GateReview } from './P6GateReview';
import { GateTemplates } from '@/lib/business/gates';
import {P6GateDecision} from './P6GateDecision';
import {P6OrganizationContactForm} from './P6OrganizationContactForm';
import {P6BusinessConfiguration} from './P6BusinessConfiguration';
import {P6ProcessFlow} from './P6ProcessFlow';
import {ProcessCatalog} from '@/lib/business/processes';
import {ImportTemplateRegistry} from '@/lib/business/importTemplates';
import {P6ImportPreview} from './P6ImportPreview';

const statuses = Object.keys(StatusRegistry) as (keyof typeof StatusRegistry)[];
const catalogueRows = Array.from({ length: 64 }, (_, index) => ({ id: String(index), name: `Composant ${String(index + 1).padStart(2, "0")}`, status: statuses[index % statuses.length], description: "Ligne du catalogue interne — aucune donnée métier", order: index + 1 }));
const help = { page: "golden", why: "Vérifier les conventions UI et métier communes.", contains: "Les composants partagés, contrats métier, KPI et glossaire.", audience: "Founder uniquement, autorité vérifiée côté serveur.", actions: "Les exemples modifient uniquement l’état local du catalogue ; exports réels des registres.", relations: "Admin, Profile et futurs modules réutilisent les mêmes moteurs Golden." };

export default function P6GoldenHarness() {
  const [timezone,setTimezone]=useState('Europe/Paris');
  const [reason,setReason]=useState("");
  const [drawer, setDrawer] = useState(false);
  const [modal, setModal] = useState(false);
  const [tab, setTab] = useState<"components" | "states">("components");
  const [name, setName] = useState("Libellé initial");
  const [savedName, setSavedName] = useState(name);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [module, setModule] = useState("");
  const [selectedId, setSelectedId] = useState<string>();
  const [scenario, setScenario] = useState("populated");
  const [directoryForm,setDirectoryForm]=useState<'organization'|'contact'|null>(null);
  const [configurationExample,setConfigurationExample]=useState(false);
  const [processId,setProcessId]=useState('COMMERCE');
  const [kpiTone, setKpiTone] = useState<"info" | "success" | "warning" | "danger" | "neutral">("warning");
  const rows = scenario === "populated" ? catalogueRows.filter(row => (!status || row.status === status) && (!module || (Number(row.id) % 2 ? "shell" : "golden") === module)) : [];
  return <div className="golden-page space-y-5"><P6PageHeader title="Catalogue Golden interne" context="Développement · sans mutation backend" description="Composants partagés P6ONE SaaS" guidance={<P6Help entry={help} />} />
    <section aria-label="Grand sélecteur recherchable"><h2 className="mb-3 text-sm font-bold">Searchable large select</h2><P6SearchableSelect label="Fuseau horaire du catalogue" value={timezone} options={timezoneOptions(timezone)} onChange={setTimezone}/></section>
    <section aria-label="Branding"><h2 className="mb-3 text-sm font-bold">Branding · Light/Dark</h2><div className="flex items-center gap-6"><BrandMark variant="wordmark" className="h-40 w-40" /><BrandMark variant="symbol" className="h-12 w-12" /><p className="text-sm">Assets officiels selon le thème. Aucun logo recréé.</p></div></section>
    <section aria-label="KPI"><h2 className="mb-3 text-sm font-bold">KPI</h2><P6KpiGroup>{[<P6KpiCard key="a" label="États canoniques" value={statuses.length} tone="info" description="Source : StatusRegistry" />, <P6KpiCard key="b" label="Lignes du catalogue" value={catalogueRows.length} tone="success" description="Catalogue local uniquement" />, <P6KpiCard key="c" label="Mutation distante" value="Aucune" tone="neutral" description="Aucune écriture backend" />, <P6KpiCard key="d" label="Variante de catalogue" value={kpiTone} tone={kpiTone} icon={AlertTriangle} description="Aperçu technique, pas une alerte métier" />]}</P6KpiGroup><label className="mt-3 block text-sm font-semibold">Variante KPI<select aria-label="Variante KPI" className={`mt-1 ${goldenInputClassName}`} value={kpiTone} onChange={e => setKpiTone(e.target.value as typeof kpiTone)}>{["info", "success", "warning", "danger", "neutral"].map(tone => <option key={tone} value={tone}>{tone}</option>)}</select></label></section>
    <P6Tabs ariaLabel="Sections du catalogue" value={tab} onChange={setTab} items={[{ key: "components", label: "Composants", icon: LayoutGrid }, { key: "states", label: "États", icon: List }]} />
    <section aria-label="Statuts canoniques"><h2 className="mb-3 text-sm font-bold">Statuses · états, pas filtres</h2><div className="flex flex-wrap gap-2">{statuses.map(status => <P6StatusBadge key={status} status={status} />)}</div></section>
    <section className="flex flex-wrap gap-2" aria-label="Boutons">{(["primary", "secondary", "success", "warning", "danger", "ghost"] as const).map(variant => <P6Button key={variant} variant={variant} onClick={() => setMessage(`Action ${variant} exécutée localement.`)}>{({ primary: "Principal", secondary: "Secondaire", success: "Succès", warning: "Attention", danger: "Danger", ghost: "Discret" })[variant]}</P6Button>)}<P6Button onClick={() => setDrawer(true)}>Ouvrir le drawer</P6Button><P6Button onClick={() => setModal(true)}>Ouvrir la confirmation</P6Button></section>
    {message && <p role="status" className="text-sm">{message}</p>}
    <section aria-label="Contrat des menus" className="flex items-center gap-3"><h2 className="text-sm font-bold">Action Menu</h2><P6ActionMenu label="Navigation du catalogue" extraItems={[{label: "Vue plateforme", icon: ArrowRight, href: "/platform"}, {label: "Action sans exécution", icon: ArrowRight}]} /><P6ActionMenu label="Menu vide" /></section>
    <P6ScopeFilterPanel scope={[{key: "module", label: "Module", value: module, onChange: setModule, options: [{value: "", label: "Tous les composants"}, {value: "golden", label: "Golden"}, {value: "shell", label: "AppShell"}]}]} filters={[{key: "status", label: "Statut", value: status, onChange: setStatus, options: [{value: "", label: "Tous les statuts"}, ...statuses.map(value => ({value, label: StatusRegistry[value].fr}))]}]} resultCount={rows.length} active={Boolean(status || module)} onReset={() => {setStatus(""); setModule("");}} />
    <label className="block text-sm font-semibold">Scénario visuel local — sans changement de tenant<select aria-label="Scénario visuel local" className={`mt-1 ${goldenInputClassName}`} value={scenario} onChange={e => setScenario(e.target.value)}><option value="populated">Catalogue rempli</option><option value="table-empty">Table vide</option><option value="tenant-empty">Organisation sans contenu — état UI simulé</option></select></label>
    {tab === "components" ? <P6DataTable label="Composants partagés" rows={rows} selectedId={selectedId} exportConfig={{fileName: "p6-golden-catalogue"}} emptyTitle={scenario === "tenant-empty" ? "Aucune donnée dans cette organisation" : "Aucune donnée"} emptyDescription={scenario === "tenant-empty" ? "Ce scénario local démontre une organisation sans contenu. Dans le produit, vérifiez votre organisation autorisée ou contactez votre administrateur." : "Ce tableau ne contient encore aucune entrée. Vérifiez le périmètre autorisé ou consultez l’aide de la page."} columns={[{ key: "name", label: "Composant", value: row => row.name }, { key: "order", label: "Ordre", value: row => row.order }, { key: "status", label: "Statut", value: row => StatusRegistry[row.status].fr, render: row => <P6StatusBadge status={row.status} /> }, { key: "description", label: "Description", value: row => row.description }]} onSelect={row => setSelectedId(row.id)} renderCard={row => <article className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">{row.name}</h3><P6ActionMenu label={row.name} onView={() => setDrawer(true)} /></div><P6StatusBadge status={row.status} /><p className="mt-2 text-xs">{row.description}</p></article>} actions={row => <P6ActionMenu label={row.name} onView={() => setDrawer(true)} />} /> : <div className="grid gap-4 md:grid-cols-2"><P6EmptyState title="Aucune donnée" description="Ajoutez une entrée autorisée pour commencer." action={<P6Button onClick={() => setDrawer(true)}>Voir le formulaire</P6Button>} /><P6Loading /></div>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><h2 className="mb-3 text-sm font-bold">Formulaire local — état dirty</h2><P6Form dirty={name !== savedName} valid={Boolean(name.trim())} onSave={async () => setSavedName(name)}><label className="block text-sm font-semibold">Libellé <span className="text-rose-600 dark:text-rose-400">*</span><input required aria-label="Libellé du composant" value={name} onChange={e => setName(e.target.value)} className={`mt-2 ${goldenInputClassName}`} /></label>{!name.trim() && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Le libellé est obligatoire.</p>}</P6Form></section>
    <section aria-label="Règles Golden partagées" className="space-y-3"><h2 className="text-sm font-bold">Actions 0/1/2+ · liste 2 +N · obligatoire *</h2><div className="flex flex-wrap items-center gap-4"><P6ActionMenu label="aucune action"/><P6ActionMenu label="action unique" onView={()=>setDrawer(true)}/><P6ActionMenu label="actions multiples" onView={()=>setDrawer(true)} onEdit={()=>setModal(true)}/><P6OverflowList title="Modules autorisés" items={["Projets","Commerce","Finance","Documents"].map(label=>({id:label,label}))}/></div><P6ReasonField value={reason} onChange={setReason}/><P6Tabs wrap items={([{key:"components",label:"Profil",icon:List},{key:"states",label:"Sécurité",icon:LayoutGrid}] as const)} value={tab} onChange={setTab} ariaLabel="Onglets sans scroll"/></section>
    {drawer && <P6Drawer title="Détail du composant" subtitle="Exemple local sans écriture distante" onClose={() => setDrawer(false)} footer={<P6Button onClick={() => setDrawer(false)}>Fermer le détail</P6Button>}>{Array.from({ length: 15 }, (_, index) => <p key={index} className="text-sm leading-7">Section {index + 1} : informations lisibles dans le corps défilant du drawer partagé.</p>)}</P6Drawer>}
    <P6BusinessCatalogue />
    <section aria-label="Processus et documents" className="space-y-3">
      <label className="block text-sm font-semibold">Processus de référence<select className={`mt-1 ${goldenInputClassName}`} value={processId} onChange={e=>setProcessId(e.target.value)}>{ProcessCatalog.map(p=><option key={p.processId} value={p.processId}>{p.name}</option>)}</select></label>
      <P6ProcessFlow process={ProcessCatalog.find(p=>p.processId===processId)!}/>
      <p className="text-xs text-slate-600 dark:text-slate-300">Modèles structurés préparés. Ce catalogue ne propose pas d’import serveur ni de génération documentaire non raccordés au backend.</p>
      <a className="inline-flex rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold focus-visible:outline-2 dark:border-slate-600" href="/templates/p6one-lot6b-templates-v1.xlsx" download>Télécharger les 12 modèles Excel — brouillons</a>
      <P6DataTable label="Schémas des modèles Excel" rows={ImportTemplateRegistry.map(t=>({...t,id:t.key}))} exportConfig={{fileName:'p6one-template-schemas'}} columns={[{key:'label',label:'Modèle',value:t=>t.label,filter:{kind:'text'}},{key:'version',label:'Version',value:t=>t.version},{key:'fields',label:'Colonnes',value:t=>t.fields.length},{key:'required',label:'Champs obligatoires',value:t=>t.fields.filter(f=>f.required).map(f=>f.label).join(', '),render:t=><P6OverflowList title={`Champs obligatoires — ${t.label}`} items={t.fields.filter(f=>f.required).map(f=>({id:f.key,label:f.label}))}/>}]}/>
    </section>
    <P6ImportPreview/>
    <section aria-label="Revue métier — démonstration locale" className="space-y-3">
      <h2 className="text-sm font-bold">Checklist AVV · démonstration locale</h2>
      <p className="text-sm">Critères et score du template partagé. Modifications locales uniquement, sans enregistrement backend ni décision métier.</p>
      <P6GateReview gateKind={GateTemplates[0].kind} title="Qualification AO — catalogue local" criteria={GateTemplates[0].criteria} answers={[]} policy={GateTemplates[0].policy}/>
      <P6GateReview title="Checklist absente — catalogue local" criteria={[]} answers={[]} policy={GateTemplates[0].policy}/>
      <section aria-label="Décision — catalogue local" className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><h3 className="text-sm font-semibold">Décision et dérogation · exemple local</h3><p className="text-xs text-slate-600 dark:text-slate-300">Réponses de démonstration du template, sans décision métier ni sauvegarde serveur.</p><P6GateDecision gateKind={GateTemplates[0].kind} criteria={GateTemplates[0].criteria} answers={GateTemplates[0].criteria.map(c=>({key:c.key,result:'OK',evidence:'Exemple de catalogue, pas une preuve métier'}))} policy={{...GateTemplates[0].policy,allowWaiver:true}} onDecide={async(decision,why,override)=>setMessage(`Catalogue local : ${decision} ; motif renseigné ; dérogation ${override?'demandée':'absente'}. Aucune décision métier enregistrée.`)}/></section>
      <section aria-label="Formulaires annuaire — catalogue local" className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><h3 className="text-sm font-semibold">Formulaires canoniques · exemple local</h3><p className="mb-2 text-xs text-slate-600 dark:text-slate-300">Structure et contrôles seulement. Le catalogue ne crée aucune organisation ni contact.</p><div className="flex flex-wrap gap-2"><P6Button onClick={()=>setDirectoryForm('organization')}>Formulaire organisation — catalogue</P6Button><P6Button onClick={()=>setDirectoryForm('contact')}>Formulaire contact — catalogue</P6Button></div></section>
    </section>
    {directoryForm&&<P6OrganizationContactForm kind={directoryForm} parties={[]} onClose={()=>setDirectoryForm(null)} onSave={async()=>setMessage('Formulaire du catalogue validé localement. Aucune donnée métier créée ni sauvegardée.')}/>}
    <section aria-label="Configuration métier — catalogue local"><p className="text-xs">Démonstration des champs et de la publication versionnée. Aucun compteur ni modèle serveur modifié.</p><P6Button onClick={()=>setConfigurationExample(true)}>Configuration — catalogue local</P6Button></section>
    {configurationExample&&<P6BusinessConfiguration onClose={()=>setConfigurationExample(false)} configuration={{numbering:[{entity:'opportunity',prefix:'OPP',padding:6,reset:'ANNUAL',started:false},{entity:'project',prefix:'PRJ',padding:6,reset:'ANNUAL',started:true}],canPublishTemplate:true}} templates={GateTemplates.map(t=>({id:`catalogue-${t.kind}`,kind:t.kind,version:t.version,title:t.title??t.kind,criteria:t.criteria,go_threshold:t.policy.go,conditional_threshold:t.policy.conditional,allow_waiver:t.policy.allowWaiver}))} command={async()=>setMessage('Configuration validée uniquement dans le catalogue local. Aucun changement serveur.')}/>}
    <P6Modal title="Confirmer l’action locale" open={modal} onClose={() => setModal(false)} onConfirm={() => { setMessage("Confirmation locale exécutée."); setModal(false); }}>Aucune donnée serveur ne sera modifiée.</P6Modal>
  </div>;
}
