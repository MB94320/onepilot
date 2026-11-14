"use client";

import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ROLE_SIMULATION_PERSONAS } from "@/lib/admin/adminDirectory";
import {useShellLanguage} from '@/lib/p6-ui/shellCopy';
import {getRoleSimulationCopy,roleSimulationPersonaCopy} from './RoleSimulationCopy';

export type RoleSimulationStatus = { available: boolean; active: boolean; role?: string; personaId?: string; expiresAt?: string; foundationReady?: boolean };

export default function RoleSimulationBanner({status,onStatusChange}:{
  status:RoleSimulationStatus|null;
  onStatusChange:(status:RoleSimulationStatus)=>void;
}) {
  const language=useShellLanguage(),copy=getRoleSimulationCopy(language);
  const params = useParams<{ orgId?: string }>();
  const router = useRouter();
  const [personaId, setPersonaId] = useState("founder_superadmin");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [busy,setBusy]=useState(false);
  const updating=useRef(false);
  const orgId = typeof params?.orgId === "string" ? params.orgId : "";

  if (!status?.available) return null;

  async function update(method:"POST"|"DELETE",body?:string) {
    if(updating.current)return;
    updating.current=true;
    setBusy(true);
    setMessage("");
    try{
      const response=await fetch("/api/role-simulation",{
        method,...(body?{headers:{"content-type":"application/json"},body}:{}),
      });
      if(!response.ok){
        setMessage(method==="POST"&&response.status!==503?copy.denied:copy.unavailable);
        return;
      }
      const next=await response.json() as RoleSimulationStatus;
      if(next.active!==(method==="POST"))throw new Error("ROLE_SIMULATION_STATUS_UNAVAILABLE");
      onStatusChange({...next,available:true});
      router.refresh();
    }catch{
      setMessage(copy.unavailable);
    }finally{
      updating.current=false;
      setBusy(false);
    }
  }

  async function start() {
    const persona=ROLE_SIMULATION_PERSONAS.find(item=>item.id===personaId);
    if(!persona){setMessage(copy.invalidRole);return;}
    if("realView" in persona&&persona.realView){await update("DELETE");return;}
    await update("POST",JSON.stringify({organization:orgId,role:persona.canonicalRole,personaId:persona.id}));
  }

  if (status.active) {
    const persona = ROLE_SIMULATION_PERSONAS.find((item) => item.id === status.personaId)
      ?? ROLE_SIMULATION_PERSONAS.find((item) => item.canonicalRole === status.role && !("realView" in item));
    const label = persona ? roleSimulationPersonaCopy(persona,language).label : status.role;
    return <div role="status" className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"><span className="inline-flex items-center gap-2"><Eye className="h-4 w-4" />{copy.activePrefix} : {label}. {copy.realIdentity}</span><button type="button" onClick={()=>void update("DELETE")} disabled={busy} className="inline-flex h-8 items-center gap-2 rounded-lg bg-amber-950 px-3 text-white hover:bg-black dark:bg-amber-200 dark:text-amber-950"><EyeOff className="h-4 w-4" />{copy.stop}</button>{message&&<span role="status">{message}</span>}</div>;
  }

  const personas=ROLE_SIMULATION_PERSONAS.map(item=>roleSimulationPersonaCopy(item,language));
  const matching = personas.filter((item) => `${item.label} ${item.family} ${item.domain}`.toLocaleLowerCase(language==='EN'?'en':'fr').includes(search.trim().toLocaleLowerCase(language==='EN'?'en':'fr')));
  return <div className="flex min-h-11 flex-wrap items-center justify-end gap-2 border-b border-violet-200 bg-violet-50 px-4 py-2 text-xs dark:border-violet-900 dark:bg-violet-950/30"><span className="inline-flex items-center gap-2 font-bold text-violet-800 dark:text-violet-200"><ShieldCheck className="h-4 w-4" />{copy.title}</span><input aria-label={copy.searchAria} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.searchPlaceholder} className="h-8 w-40 rounded-lg border border-violet-200 bg-white px-2 text-slate-800 dark:border-violet-800 dark:bg-slate-950 dark:text-white" /><select aria-label={copy.selectAria} value={personaId} onChange={(event) => setPersonaId(event.target.value)} className="h-8 max-w-64 rounded-lg border border-violet-200 bg-white px-2 font-semibold text-slate-800 dark:border-violet-800 dark:bg-slate-950 dark:text-white">{matching.length ? matching.map((item) => <option key={item.id} value={item.id}>{item.family} · {item.label}</option>) : <option value={personaId}>{copy.noMatch}</option>}</select><button type="button" onClick={start} disabled={busy||!matching.length} className="h-8 rounded-lg bg-violet-700 px-3 font-bold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50">{copy.activate}</button>{message && <span role="status" className="font-semibold text-amber-700 dark:text-amber-300">{message}</span>}</div>;
}
