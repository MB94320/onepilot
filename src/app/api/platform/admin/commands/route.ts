import { handleAdminCommand } from "@/lib/server/admin/commandHandler";
export async function POST(request:Request){return handleAdminCommand(request,"platform");}
