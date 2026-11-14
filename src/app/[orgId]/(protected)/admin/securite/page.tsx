import { AdminRoute } from "@/components/admin/AdminRoute";
import {adminServerPage} from '@/lib/admin/adminUsersWorkspace';

export default async function Page({params,searchParams}: {
  params: Promise<{orgId: string}>;
  searchParams: Promise<{page?: string | string[]}>;
}) {
  const [{orgId},{page}] = await Promise.all([params,searchParams]);
  return <AdminRoute scope="tenant" reference={orgId} section="security" page={adminServerPage(page)}/>;
}
