"use client";

import {useQuery} from "@tanstack/react-query";
import {useState,type FormEvent} from "react";
import {KeyRound,Settings2} from "lucide-react";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {P6Button,P6CoverageNotice,P6EmptyState,P6Loading,P6Modal,P6SectionCard} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {useP6Tenant} from "@/components/p6/P6TenantContext";
import {useAuth} from "@/lib/AuthContext";
import type {PulseQuota} from "@/lib/business/pulseAdmission";

type ProviderId="openai"|"anthropic"|"google";
type Connection={
  provider:ProviderId;
  model:string;
  accountLabel:string;
  monthlyLimitCents:number;
  currency:"EUR";
  status:"configured"|"revoked";
  updatedAt:string;
};
type ProviderSettings={
  availability:"ready"|"storage_unavailable"|"encryption_unavailable";
  inference:"budget_approval_required";
  canManage:boolean;
  connections:Connection[];
  providers:{id:ProviderId;label:string}[];
  routing:{included:{quota:PulseQuota;state:string};byok:{provider:ProviderId;quota:PulseQuota;state:string}[]};
};
type ProviderCommand=
  | {action:"save";provider:ProviderId;model:string;accountLabel:string;monthlyLimitCents:number;apiKey?:string}
  | {action:"revoke";provider:ProviderId};

const providerCopy={
  FR:{
    included:"IA incluse P6ONE",includedUnavailable:"Inférence en attente du GO budgétaire. La consommation et le quota ne sont pas mesurés.",
    own:"Fournisseur connecté · BYOK",ownHelp:"Utilisez une clé API distincte de votre abonnement grand public. Pulse ne bascule vers aucun fournisseur sans votre accord.",
    provider:"Fournisseur",model:"Identifiant du modèle",account:"Nom du compte API",budget:"Plafond mensuel (EUR)",
    key:"Clé API",newKey:"Nouvelle clé API (facultatif)",save:"Enregistrer la connexion",revoke:"Révoquer la connexion",
    confirm:"Révoquer ce fournisseur pour cette organisation ?",revoked:"Révoquée",configured:"Clé enregistrée",
    empty:"Aucune clé enregistrée",test:"Tester la connexion",testLocked:"Test fournisseur en attente du GO budgétaire.",
    quotaTitle:"Quota du fournisseur",spent:"Consommation engagée",remaining:"Solde disponible",notMeasured:"Non mesuré",period:"Période UTC",
    disconnected:"Aucune connexion active pour ce fournisseur.",
    readOnly:"Configuration réservée aux administrateurs habilités.",retry:"Réessayer",saved:"Connexion enregistrée.",removed:"Connexion révoquée.",
    storage:"Le stockage chiffré des connexions doit être activé sur cet environnement.",
    encryption:"Le chiffrement serveur des connexions est indisponible.",
    unavailable:"Les paramètres fournisseurs sont indisponibles.",
    denied:"Accès refusé. La session et les droits de cette organisation sont requis.",
    invalid:"Vérifiez le modèle, le compte, le plafond et la clé avant de réessayer.",
    failure:"La modification n’a pas pu être enregistrée.",
  },
  EN:{
    included:"P6ONE included AI",includedUnavailable:"Inference is awaiting budget approval. Usage and quota are not measured.",
    own:"Connected provider · BYOK",ownHelp:"Use a separate API key from your consumer subscription. Pulse only switches providers with your consent.",
    provider:"Provider",model:"Model identifier",account:"API account label",budget:"Monthly limit (EUR)",
    key:"API key",newKey:"New API key (optional)",save:"Save connection",revoke:"Revoke connection",
    confirm:"Revoke this provider for this organization?",revoked:"Revoked",configured:"Key recorded",
    empty:"No key recorded",test:"Test connection",testLocked:"Provider tests are awaiting budget approval.",
    quotaTitle:"Provider quota",spent:"Committed usage",remaining:"Remaining balance",notMeasured:"Not measured",period:"UTC period",
    disconnected:"There is no active connection for this provider.",
    readOnly:"Configuration is restricted to authorized administrators.",retry:"Try again",saved:"Connection saved.",removed:"Connection revoked.",
    storage:"Encrypted connection storage must be enabled in this environment.",
    encryption:"Server-side connection encryption is unavailable.",
    unavailable:"Provider settings are unavailable.",
    denied:"Access denied. A session and access to this organization are required.",
    invalid:"Check the model, account, limit and key before trying again.",
    failure:"The change could not be saved.",
  },
} as const;

export function P6AiProviders({orgId}:{orgId:string}) {
  const english=useP6SelectorLanguage()==="EN";
  const copy=providerCopy[english?"EN":"FR"];
  const {active,allowedModules,loading,switching,error}=useP6Tenant();
  const {rawUser}=useAuth();
  const [selected,setSelected]=useState<ProviderId>("openai");
  const [revoking,setRevoking]=useState(false);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState<{text:string;error:boolean}|null>(null);
  const inScope=Boolean(rawUser&&active&&(active.id===orgId||active.slug===orgId)&&
    allowedModules.includes("ai")&&allowedModules.includes("documents")&&!loading&&!switching&&!error);
  const endpoint="/api/organizations/"+encodeURIComponent(orgId)+"/ai/providers";
  const query=useQuery({
    queryKey:["pulse-provider-settings",rawUser?.id,active?.id],
    enabled:inScope,retry:false,staleTime:0,gcTime:0,
    queryFn:async({signal}):Promise<ProviderSettings>=>{
      const response=await fetch(endpoint,{signal,credentials:"same-origin",cache:"no-store"});
      if(!response.ok)throw new Error(response.status===401||response.status===403?"denied":"unavailable");
      return await response.json();
    },
  });
  if(loading||switching||query.isPending&&inScope)return <P6Loading rows={3}/>;
  if(!inScope)return <P6EmptyState title={copy.own} description={copy.denied}/>;
  if(query.isError||!query.data)return <P6EmptyState title={copy.own}
    description={query.error?.message==="denied"?copy.denied:copy.unavailable}
    action={<P6Button onClick={()=>void query.refetch()}>{copy.retry}</P6Button>}/>;
  const {connections,providers,availability,canManage}=query.data;
  const connection=connections.find(item=>item.provider===selected);
  const route=query.data.routing.byok.find(item=>item.provider===selected);
  const configured=connection?.status==="configured";
  const editable=canManage&&availability==="ready";
  const currency=new Intl.NumberFormat(english?"en":"fr",{style:"currency",currency:"EUR"});
  const formatQuota=(cents:number|null)=>cents===null?copy.notMeasured:currency.format(cents/100);

  async function submit(command:ProviderCommand) {
    if(!editable||saving)return;
    setNotice(null);
    setSaving(true);
    try {
      const response=await fetch(endpoint,{
        method:"POST",headers:{"Content-Type":"application/json"},
        credentials:"same-origin",cache:"no-store",body:JSON.stringify(command),
      });
      if(!response.ok) {
        const message=response.status===400?copy.invalid:response.status===401||response.status===403?copy.denied:copy.failure;
        setNotice({text:message,error:true});
        return;
      }
      await query.refetch();
      setNotice({text:command.action==="save"?copy.saved:copy.removed,error:false});
    } catch {
      setNotice({text:copy.failure,error:true});
    } finally {
      setSaving(false);
      setRevoking(false);
    }
  }

  function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!editable||saving)return;
    const form=event.currentTarget;
    const data=new FormData(form);
    const apiKey=String(data.get("apiKey")??"").trim();
    const keyField=form.elements.namedItem("apiKey");
    if(keyField instanceof HTMLInputElement)keyField.value="";
    const euros=String(data.get("budget")??"").trim();
    if(!/^\d+(?:\.\d{1,2})?$/.test(euros)) {
      setNotice({text:copy.invalid,error:true});
      return;
    }
    const [units,decimal=""]=euros.split(".");
    const monthlyLimitCents=Number(units)*100+Number(decimal.padEnd(2,"0"));
    void submit({action:"save",provider:selected,model:String(data.get("model")??"").trim(),
      accountLabel:String(data.get("account")??"").trim(),monthlyLimitCents,...(apiKey?{apiKey}:{})});
  }

  return <div className="space-y-4">
    <P6CoverageNotice title={copy.included}>{copy.includedUnavailable}</P6CoverageNotice>
    <P6SectionCard title={copy.own} description={copy.ownHelp} icon={Settings2}>
      <div className="space-y-3">
        <label className="block text-xs font-semibold">
          {copy.provider}
          <select className={goldenInputClassName+" mt-1 w-full"} value={selected} disabled={saving}
            onChange={event=>{
              const provider=providers.find(item=>item.id===event.target.value);
              if(provider)setSelected(provider.id);
              setNotice(null);
            }}>
            {providers.map(provider=><option key={provider.id} value={provider.id}>{provider.label}</option>)}
          </select>
        </label>
        {availability!=="ready"&&<P6CoverageNotice title={copy.unavailable} tone="warning">
          {availability==="storage_unavailable"?copy.storage:copy.encryption}
        </P6CoverageNotice>}
        {availability==="ready"&&<p className="flex items-center gap-2 text-sm">
          <KeyRound aria-hidden className="size-4"/>{configured?copy.configured:connection?copy.revoked:copy.empty}
        </p>}
        {editable&&<form key={selected+"-"+(connection?.updatedAt??"new")} onSubmit={save} autoComplete="off" className="space-y-3">
          <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold">{copy.model}<input className={goldenInputClassName+" mt-1 w-full"} name="model" maxLength={100} defaultValue={connection?.model} required/></label>
            <label className="block text-xs font-semibold">{copy.account}<input className={goldenInputClassName+" mt-1 w-full"} name="account" maxLength={48} defaultValue={connection?.accountLabel} required/></label>
            <label className="block text-xs font-semibold">{copy.budget}<input className={goldenInputClassName+" mt-1 w-full"} name="budget" type="number" inputMode="decimal" min="0.01" max="100000" step="0.01" defaultValue={connection?connection.monthlyLimitCents/100:undefined} required/></label>
            <label className="block text-xs font-semibold">{configured?copy.newKey:copy.key}<input className={goldenInputClassName+" mt-1 w-full"} name="apiKey" type="password" autoComplete="off" maxLength={512} required={!configured}/></label>
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <P6Button variant="primary" type="submit" loading={saving}>{copy.save}</P6Button>
            {configured&&<P6Button onClick={()=>setRevoking(true)} disabled={saving}>{copy.revoke}</P6Button>}
          </div>
        </form>}
        {availability==="ready"&&!canManage&&<p className="text-xs">{copy.readOnly}</p>}
        {availability==="ready"&&!editable&&connection&&<dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div><dt>{copy.model}</dt><dd>{connection.model}</dd></div>
          <div><dt>{copy.account}</dt><dd>{connection.accountLabel}</dd></div>
          <div><dt>{copy.budget}</dt><dd>{new Intl.NumberFormat(english?"en":"fr",{style:"currency",currency:"EUR"}).format(connection.monthlyLimitCents/100)}</dd></div>
        </dl>}
        {route&&availability==="ready"&&<P6CoverageNotice title={copy.quotaTitle}>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt>{copy.period}</dt><dd>{route.quota.period}</dd></div>
            <div><dt>{copy.budget}</dt><dd>{formatQuota(route.quota.limitCents)}</dd></div>
            <div><dt>{copy.spent}</dt><dd>{formatQuota(route.quota.committedCents)}</dd></div>
            <div><dt>{copy.remaining}</dt><dd>{formatQuota(route.quota.remainingCents)}</dd></div>
          </dl>
          <p className="mt-2">{route.state==="provider_not_connected"?copy.disconnected:copy.testLocked}</p>
        </P6CoverageNotice>}
        <div className="flex flex-wrap items-center gap-2">
          <P6Button disabled disabledReason={copy.testLocked}>{copy.test}</P6Button>
          <span className="text-xs text-slate-600 dark:text-slate-300">{copy.testLocked}</span>
        </div>
        {notice&&<p role={notice.error?"alert":"status"} className="text-sm">{notice.text}</p>}
      </div>
    </P6SectionCard>
    {revoking&&<P6Modal title={copy.revoke} open onClose={()=>setRevoking(false)} loading={saving}
      onConfirm={()=>submit({action:"revoke",provider:selected})}>{copy.confirm}</P6Modal>}
  </div>;
}
