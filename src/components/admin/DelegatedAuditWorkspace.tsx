"use client";

import {useRouter} from "next/navigation";
import {P6DataTable} from "@/components/p6/P6DataTable";
import {P6PageHeader,P6PageShell} from "@/components/p6/P6Primitives";
import {useP6SelectorLanguage} from "@/components/p6/p6SelectorLanguage";
import {adminAuditDisplay,adminAuditWorkspaceCopy} from "@/lib/admin/adminAuditWorkspaceCopy";
import type {DelegatedAuditRow} from "@/lib/admin/delegatedAudit";

export function DelegatedAuditWorkspace({reference,organization,rows,total,offset}:{
  reference:string; organization:string; rows:DelegatedAuditRow[]; total:number; offset:number;
}) {
  const language=useP6SelectorLanguage()==="EN"?"EN":"FR";
  const copy=adminAuditWorkspaceCopy[language];
  const title=language==="EN"?"Delegated audit log":"Journal d’audit délégué";
  const router=useRouter();
  return <P6PageShell composition={{header:<P6PageHeader title={title} context={organization}
    description={language==="EN"?"Review administrative events covered by your delegation.":"Consultez les événements administratifs couverts par votre délégation."}/>}}>
    <P6DataTable label={title} rows={rows} canCopy={false} canExport={false} emptyTitle={copy.empty}
      columns={[
        {key:"occurred_at",label:copy.date,value:row=>row.occurred_at,displayValue:row=>adminAuditDisplay("occurred_at",row.occurred_at,language)},
        {key:"action_key",label:copy.action,value:row=>adminAuditDisplay("action_key",row.action_key,language)},
        {key:"result",label:copy.result,value:row=>adminAuditDisplay("result",row.result,language)},
      ]}
      serverPagination={{page:Math.floor(offset/50),pageSize:50,total,
        onPageChange:page=>router.push("/"+encodeURIComponent(reference)+"/admin/audit?page="+page)}}/>
  </P6PageShell>;
}
