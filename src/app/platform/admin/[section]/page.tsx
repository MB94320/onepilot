import { AdminRoute } from "@/components/admin/AdminRoute";
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{page?:string}>}){const [{section},{page}]=await Promise.all([params,searchParams]);return <AdminRoute scope="platform" section={section} page={Number(page ?? 0)}/>;}
