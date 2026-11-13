import { handleAdminCommand } from "@/lib/server/admin/commandHandler";
export async function POST(request:Request,{params}:{params:Promise<{orgId:string}>}){const {orgId}=await params;return handleAdminCommand(request,"tenant",orgId);}
