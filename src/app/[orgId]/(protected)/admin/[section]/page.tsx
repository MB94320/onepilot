import { AdminRoute } from "@/components/admin/AdminRoute";
export default async function Page({params,searchParams}:{params:Promise<{orgId:string;section:string}>;searchParams:Promise<{page?:string}>}){const [{orgId,section},{page}]=await Promise.all([params,searchParams]);return <AdminRoute scope="tenant" reference={orgId} section={section} page={Number(page ?? 0)}/>;}
