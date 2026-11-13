import { NextResponse, type NextRequest } from "next/server";
import { readSelfProfile } from "@/lib/server/profile/readProfile";
export async function GET(request:NextRequest){
 if(request.nextUrl.search) return NextResponse.json({error:"SELF_SCOPE_DENIED"},{status:403});
 const model=await readSelfProfile();
 return model ? NextResponse.json(model,{headers:{"Cache-Control":"private, no-store"}}) : NextResponse.json({error:"AUTH_REQUIRED"},{status:401});
}
