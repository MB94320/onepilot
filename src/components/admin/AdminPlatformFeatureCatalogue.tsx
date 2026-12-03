import {useState} from "react";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6CoverageNotice,P6Drawer,P6PropertyGrid,P6SemanticBadge} from "@/components/p6/P6Primitives";
import type {AdminPlatformFeature} from "@/lib/admin/adminPlatformFeatureCatalogue";
import {domainLabel} from "@/lib/p6-ui/domainLabels";

const copy={
 FR:{
  title:"Catalogue fonctionnel de la plateforme",category:"Catégorie",feature:"Fonctionnalité",module:"Module",
  featureId:"Référence de la fonctionnalité",entitlement:"Droit de licence associé",availability:"Disponibilité au catalogue",
  unknownModule:"Module non associé",activeModule:"Module actif",inactiveModule:"Module inactif",
  AVAILABLE:"Disponible",PLANNED:"Prévue",CONTRACT:"Soumise à contrat",
  description:"La disponibilité publiée décrit une fonctionnalité du produit. Les licences, rôles et périmètres s’appliquent séparément.",
  unavailable:"Source du catalogue fonctionnel indisponible.",source:"Cette consultation utilise le catalogue canonique sous une session plateforme vérifiée.",
  empty:"Aucune fonctionnalité enregistrée",
 },
 EN:{
  title:"Platform feature catalogue",category:"Category",feature:"Feature",module:"Module",
  featureId:"Feature reference",entitlement:"Associated licence entitlement",availability:"Catalogue availability",
  unknownModule:"No associated module",activeModule:"Active module",inactiveModule:"Inactive module",
  AVAILABLE:"Available",PLANNED:"Planned",CONTRACT:"Contract required",
  description:"Published availability describes the product feature. Licences, roles and data scopes are evaluated separately.",
  unavailable:"Feature catalogue source unavailable.",source:"This view uses the canonical catalogue under a verified platform session.",
  empty:"No recorded features",
 },
} as const;

export function AdminPlatformFeatureCatalogue({features,language}:{
 features:AdminPlatformFeature[]|null;language:keyof typeof copy;
}){
 const labels=copy[language];
 const [detail,setDetail]=useState<AdminPlatformFeature|null>(null);
 const renderModuleLabel=(feature:AdminPlatformFeature)=>{
  if(!feature.module_key)return labels.unknownModule;
  if(language==="FR")return feature.module_label??feature.module_key;
  const english=domainLabel(feature.module_key,"en");
  return english===domainLabel("","en")?feature.module_label??feature.module_key:english;
 };
 return <section aria-label={labels.title} className="space-y-2">
  {features===null?<P6CoverageNotice title={labels.unavailable} tone="warning">{labels.source}</P6CoverageNotice>:<>
  <P6DataTable<AdminPlatformFeature> label={labels.title} contextKey="admin-platform-features" rows={features} emptyTitle={labels.empty}
   legend={labels.description} onSelect={setDetail} selectedId={detail?.id}
   exportConfig={{fileName:"p6one-platform-features"}}
   columns={[
    {key:"feature",label:labels.feature,value:feature=>feature.fr_label,filter:{kind:"text"}},
    {key:"module",label:labels.module,value:renderModuleLabel,filter:{kind:"text"}},
    {key:"category",label:labels.category,value:feature=>feature.category,filter:{kind:"text"}},
    {key:"availability",label:labels.availability,value:feature=>labels[feature.availability],filter:{kind:"text"},
     render:feature=><P6SemanticBadge label={labels[feature.availability]} semanticValue={feature.availability}
      tone={feature.availability==="AVAILABLE"?"success":feature.availability==="CONTRACT"?"warning":"neutral"}/>},
   ]}/>
  {detail&&<P6Drawer title={detail.fr_label} onClose={()=>setDetail(null)}>
   <div className="space-y-3">
    <p className="text-sm">{detail.description}</p>
    <P6PropertyGrid columns={2} items={[
     {label:labels.featureId,value:detail.feature_key},
     {label:labels.module,value:detail.module_active===null?renderModuleLabel(detail):`${renderModuleLabel(detail)} · ${detail.module_active?labels.activeModule:labels.inactiveModule}`},
     {label:labels.entitlement,value:detail.entitlement_key},
     {label:labels.availability,value:labels[detail.availability]},
    ]}/>
    {detail.scope_note&&<p className="text-sm">{detail.scope_note}</p>}
   </div>
  </P6Drawer>}
  </>}
 </section>;
}
