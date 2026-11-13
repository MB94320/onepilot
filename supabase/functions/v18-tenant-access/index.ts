import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") {
    return Response.json({ allowed: false, code: "VALIDATION_ERROR" }, { status: 405, headers: cors });
  }
  const authorization = request.headers.get("Authorization");
  if (!authorization) {
    return Response.json({ allowed: false, code: "FORBIDDEN" }, { status: 401, headers: cors });
  }
  try {
    const body = await request.json();
    const tenantId = typeof body.tenantId === "string" ? body.tenantId : "";
    const moduleKey = typeof body.module === "string" ? body.module : "";
    const permission = typeof body.permission === "string" ? body.permission.toUpperCase() : "";
    const scope = typeof body.scope === "string" ? body.scope : "tenant";
    const scopeId = typeof body.scopeId === "string" ? body.scopeId : null;
    if (!tenantId || !moduleKey || !permission) {
      return Response.json({ allowed: false, code: "VALIDATION_ERROR" }, { status: 400, headers: cors });
    }
    const client = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authorization } } },
    );
    const { data, error } = await client.rpc("p6one_authorization_decision", {
      p_organization_id: tenantId,
      p_module_key: moduleKey,
      p_permission_key: permission,
      p_scope_key: scope,
      p_scope_id: scopeId,
    });
    if (error) {
      return Response.json({ allowed: false, code: "FORBIDDEN", detail: error.code }, { status: 403, headers: cors });
    }
    const allowed = data?.allowed === true;
    return Response.json(data, { status: allowed ? 200 : 403, headers: cors });
  } catch {
    return Response.json({ allowed: false, code: "VALIDATION_ERROR" }, { status: 400, headers: cors });
  }
});
