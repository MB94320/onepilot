import {BusinessWorkflowNav} from "@/components/layout/BusinessLocalNav";
import { P6PageHeader } from "@/components/p6/P6Primitives";
import type {HelpEntry} from '@/lib/v18-core';

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  primaryAction?: React.ReactNode;
  children?: React.ReactNode;
  help?: HelpEntry;
  helpAction?: React.ReactNode;
  guidance?: React.ReactNode;

  /*
   * flush supprime la marge basse interne.
   * À utiliser dans les pages structurées avec space-y-6.
   */
  flush?: boolean;
};

export default function PageHeader({
  title,
  subtitle,
  actions,
  primaryAction,
  children,
  help,
  helpAction,
  guidance,
  flush = false,
}: PageHeaderProps) {
  return (
    <div data-p6-page-header-adapter className={flush ? "" : "mb-4"}>
      <P6PageHeader title={title} description={subtitle} actions={actions||children?<>{actions}{children}</>:undefined} primaryAction={primaryAction} help={help} helpAction={helpAction} guidance={guidance} />
      <BusinessWorkflowNav/>
    </div>
  );
}
