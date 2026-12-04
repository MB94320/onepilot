import {useSearchParams} from "next/navigation";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6Button,P6CoverageNotice,P6Drawer,P6PropertyGrid,P6SemanticBadge} from "@/components/p6/P6Primitives";
import {useWorkspaceQuery} from "@/components/p6/useWorkspaceQuery";
import {adminFeatureCatalogueWorkspaceDefaults,adminPlatformFeatureSelection,type AdminPlatformFeature} from "@/lib/admin/adminPlatformFeatureCatalogue";
import {domainLabel} from "@/lib/p6-ui/domainLabels";

const copy={
 FR:{
  title:"Catalogue fonctionnel de la plateforme",category:"Catégorie",feature:"Fonctionnalité",module:"Module",
  featureId:"Référence de la fonctionnalité",entitlement:"Droit de licence associé",availability:"Disponibilité au catalogue",
  unknownModule:"Module non associé",activeModule:"Module actif",inactiveModule:"Module inactif",
  AVAILABLE:"Disponible",PLANNED:"Prévue",CONTRACT:"Soumise à contrat",
  description:"La disponibilité publiée décrit une fonctionnalité du produit. Les licences, rôles et périmètres s’appliquent séparément.",
  unavailable:"Source du catalogue fonctionnel indisponible.",source:"Cette consultation utilise le catalogue canonique sous une session plateforme vérifiée.",
  empty:"Aucune fonctionnalité enregistrée",unrecognized:"Fonctionnalité indisponible dans ce catalogue.",reset:"Effacer la référence",
  unrecognizedHelp:"Sélectionnez une fonctionnalité du catalogue pour ouvrir sa fiche.",
 },
 EN:{
  title:"Platform feature catalogue",category:"Category",feature:"Feature",module:"Module",
  featureId:"Feature reference",entitlement:"Associated licence entitlement",availability:"Catalogue availability",
  unknownModule:"No associated module",activeModule:"Active module",inactiveModule:"Inactive module",
  AVAILABLE:"Available",PLANNED:"Planned",CONTRACT:"Contract required",
  description:"Published availability describes the product feature. Licences, roles and data scopes are evaluated separately.",
  unavailable:"Feature catalogue source unavailable.",source:"This view uses the canonical catalogue under a verified platform session.",
  empty:"No recorded features",unrecognized:"Feature unavailable in this catalogue.",reset:"Clear reference",
  unrecognizedHelp:"Select a feature in the catalogue to open its details.",
 },
} as const;

export function AdminPlatformFeatureCatalogue({features,language}:{
 features:AdminPlatformFeature[]|null;language:keyof typeof copy;
}){
 const labels=copy[language];
 const references=useSearchParams().getAll("admin_feature");
 const [,updateWorkspace]=useWorkspaceQuery(adminFeatureCatalogueWorkspaceDefaults);
 const detail=features?adminPlatformFeatureSelection(features,references):null;
 function setDetail(feature:AdminPlatformFeature|null){updateWorkspace({admin_feature:feature?.feature_key??""});}
 const renderModuleLabel=(feature:AdminPlatformFeature)=>{
  if(!feature.module_key)return labels.unknownModule;
  if(language==="FR")return feature.module_label??feature.module_key;
  const english=domainLabel(feature.module_key,"en");
  return english===domainLabel("","en")?feature.module_label??feature.module_key:english;
 };
 const displayColumns=[
  {key:"feature",label:labels.feature,value:(feature:AdminPlatformFeature)=>feature.fr_label,filter:{kind:"text" as const}},
  {key:"module",label:labels.module,value:renderModuleLabel,filter:{kind:"text" as const}},
  {key:"category",label:labels.category,value:(feature:AdminPlatformFeature)=>feature.category,filter:{kind:"text" as const}},
  {key:"availability",label:labels.availability,value:(feature:AdminPlatformFeature)=>labels[feature.availability],filter:{kind:"text" as const},
   render:(feature:AdminPlatformFeature)=><P6SemanticBadge label={labels[feature.availability]} semanticValue={feature.availability}
    tone={feature.availability==="AVAILABLE"?"success":feature.availability==="CONTRACT"?"warning":"neutral"}/>},
 ];
 const exportColumns=[
  {key:"feature_key",label:labels.featureId,value:(feature:AdminPlatformFeature)=>feature.feature_key},
  ...displayColumns.map(({key,label,value})=>({key,label,value})),
  {key:"entitlement_key",label:labels.entitlement,value:(feature:AdminPlatformFeature)=>feature.entitlement_key},
 ];
 return <section aria-label={labels.title} className="space-y-2">
  {features===null?<P6CoverageNotice title={labels.unavailable} tone="warning">{labels.source}</P6CoverageNotice>:<>
  <P6DataTable<AdminPlatformFeature> label={labels.title} contextKey="admin-platform-features" rows={features} emptyTitle={labels.empty}
   legend={labels.description} onSelect={setDetail} selectedId={detail?.id}
   exportConfig={{fileName:"p6one-platform-features",columns:exportColumns}}
   columns={displayColumns}/>
  {!detail&&references.length>0&&<P6CoverageNotice title={labels.unrecognized} tone="warning"
   action={<P6Button onClick={()=>setDetail(null)}>{labels.reset}</P6Button>}>{labels.unrecognizedHelp}</P6CoverageNotice>}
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
