BEGIN;
REVOKE EXECUTE ON FUNCTION public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb) FROM authenticated;
DROP FUNCTION public.p6_pulse_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb);
REVOKE EXECUTE ON FUNCTION p6one_pulse.manage_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb) FROM authenticated;
DROP FUNCTION p6one_pulse.manage_prompt_context(uuid,text,uuid,uuid,text,boolean,jsonb);
COMMIT;
