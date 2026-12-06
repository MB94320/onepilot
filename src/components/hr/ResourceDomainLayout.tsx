import {createClient} from '@/lib/supabase/server';
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {scopedWorkspaceRoutes} from '@/lib/business/scopedWorkspaceRoutes';
import {OrganizationAuthorizationError,requireOrganizationAccess,ROLE_SIMULATION_COOKIE} from '@/lib/server/authorization/requireOrganizationAccess';
import {ResourceCapabilitiesProvider} from '@/components/hr/ResourceCapabilities';
import Link from 'next/link';
import {P6EmptyState} from '@/components/p6/P6Primitives';

function ResourceAccessDenied({kind,organizationReference}:{kind:'tenant'|'read'|'confidential';organizationReference:string}){
  const confidential=kind==='confidential';
  return <P6EmptyState title={confidential?'Accès aux dossiers confidentiels refusé':'Accès à cet espace Ressources refusé'} description={confidential?'Votre accès en lecture aux Ressources ne donne pas accès aux dossiers de recrutement. Les autorisations de lecture et d’administration RH sont nécessaires.':'Votre session ne dispose pas de l’autorisation nécessaire dans cet espace. Choisissez une organisation autorisée pour poursuivre.'} action={<Link href={confidential?`/${encodeURIComponent(organizationReference)}/rh`:'/select-organization'} className="text-sm underline underline-offset-2">{confidential?'Revenir au domaine Ressources':'Revenir aux organisations autorisées'}</Link>}/>;
}

export default async function HrMutationSecurityLayout({ children, params, exportSubmodule,refreshExportAuthority=false,confidential=false,exactSkillsRoute=false }: { children: React.ReactNode; params: Promise<{ orgId: string }>; exportSubmodule?:string;refreshExportAuthority?:boolean;confidential?:boolean;exactSkillsRoute?:boolean }) {
  const { orgId } = await params;
  const db=await createClient();
  if(!(await db.auth.getUser()).data.user)redirect('/login');
  const query=db.from('organizations').select('id');
  const organization=await (/^[0-9a-f-]{36}$/i.test(orgId)?query.eq('id',orgId):query.eq('slug',orgId)).maybeSingle();
  if(organization.error||!organization.data)return <ResourceAccessDenied kind="tenant" organizationReference={orgId}/>;
  const organizationId=organization.data.id;
  const decision=async(permission:string)=>{
    const result=await db.rpc('p6one_authorize' as never,{p_organization_id:organizationId,p_module_key:'resources',p_permission_key:permission} as never);
    return !result.error&&result.data===true;
  };
  const [canRead,canWrite,canValidate,canApprove]=await Promise.all([decision('READ'),decision('WRITE'),decision('VALIDATE'),decision('APPROVE')]);
  if(!canRead){
    if(exactSkillsRoute&&!(await cookies()).has(ROLE_SIMULATION_COOKIE)){
      const decideSkills=async(permission:'READ'|'APPROVE')=>{
        const result=await db.rpc('p6one_authorize' as never,{p_organization_id:organizationId,p_module_key:'resources',
          p_permission_key:permission,p_scope_key:scopedWorkspaceRoutes.skills.scope,p_scope_id:organizationId} as never);
        return !result.error&&result.data===true;
      };
      const [skillsRead,skillsApprove]=await Promise.all([decideSkills('READ'),decideSkills('APPROVE')]);
      if(skillsRead)return <ResourceCapabilitiesProvider value={{canRead:true,canWrite:false,canValidate:false,
        canApprove:skillsApprove,canExport:false,skillsApprovalOnly:true}}>{children}</ResourceCapabilitiesProvider>;
    }
    return <ResourceAccessDenied kind="read" organizationReference={orgId}/>;
  }
  // Do not mount the confidential client workspace for a denied reader. Keep
  // the refusal in the current shell instead of a streamed router redirect.
  if(confidential&&!await decision('ADMIN'))return <ResourceAccessDenied kind="confidential" organizationReference={orgId}/>;
  const exportRequest={orgId,module:'hr',submodule:exportSubmodule??null,action:'export',
    authorizeMembershipRoles:false,allowPlatformSuperadmin:false,requireMembership:true} as const;
  let canExport=false;
  try{
    if(!exportSubmodule)throw Error('RH_EXPORT_SCOPE_REQUIRED');
    await requireOrganizationAccess(exportRequest);
    canExport=true;
  }catch{/* Export remains a separate, explicitly governed capability. */}
  async function checkExportAction():Promise<'allowed'|'denied'|'unavailable'> {
    'use server';
    if(!exportSubmodule)return 'denied';
    try {
      const fresh=await requireOrganizationAccess(exportRequest);
      if(fresh.organizationId!==organizationId)return 'denied';
      const currentDb=await createClient();
      const read=await currentDb.rpc('p6one_authorize' as never,{p_organization_id:organizationId,
        p_module_key:'resources',p_permission_key:'READ'} as never);
      if(read.error)return 'unavailable';
      return read.data===true?'allowed':'denied';
    } catch(error) {
      return error instanceof OrganizationAuthorizationError && error.status!==503 ? 'denied' : 'unavailable';
    }
  }
  return <ResourceCapabilitiesProvider value={{canRead,canWrite,canExport,canValidate,canApprove}}
    checkExportAction={refreshExportAuthority?checkExportAction:undefined}>{children}</ResourceCapabilitiesProvider>;
}
