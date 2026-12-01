-- Disable the Pulse history endpoint while retaining private history. BYOK is unaffected.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6_pulse_prompt_threads(uuid,text,uuid,uuid,text,boolean) FROM authenticated;
COMMIT;
