import {normalizeInvitationClaimId} from "../src/lib/admin/adminInvitationClaim.ts";
import {pathToFileURL} from "node:url";

const hostedScope={
 organizationId:"7c6d9571-76da-45e1-a5e4-0ec651404afd",
 issuerId:"d99ec9e4-d17c-4803-bad4-2a7cd2854c24",
 email:"adm04-recipient@p6one.invalid",
};
const registry="p6one_admin_invite_claim.pre_auth_demo_transport";
const control="p6one_admin_invite_claim.pre_auth_control";
const invitationTable="public.admin_user_invitations";
const boundedMinutes=20;
const guardCheck=`coalesce((SELECT md5(replace(prosrc,E'\\r\\n',E'\\n'))='49b8c2c13897c53bf5feac763132d19f'
 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.issue_pre_auth(uuid,uuid,text)')),false)
 AND coalesce((SELECT md5(replace(prosrc,E'\\r\\n',E'\\n'))='374def500d310ead3453a5ee5546609b'
 FROM pg_proc WHERE oid=to_regprocedure('p6one_admin_invite_claim.reserve_pre_auth(uuid,uuid,text,text,uuid)')),false)`;

function uuidLiteral(value){
 const normalized=normalizeInvitationClaimId(value);
 if(!normalized||normalized!==value)throw new Error("Une référence UUID canonique exacte est requise.");
 return "'" + normalized + "'::uuid";
}

/** The CLI has a fixed hosted scope. Only the isolated database test supplies a fixture scope. */
export function invitationAdmissionSql(phase,invitationId,scope=hostedScope,previousInvitationId){
 const invitation=uuidLiteral(invitationId);
 const tenant=uuidLiteral(scope.organizationId);
 const owner=uuidLiteral(scope.issuerId);
 if(typeof scope.email!=="string"||!/^[a-z0-9][a-z0-9._+-]{0,62}@p6one[.]invalid$/.test(scope.email))
  throw new Error("Le destinataire doit relever du domaine synthétique réservé.");
 const email="'" + scope.email + "'";
 const match="organization_id="+tenant+" AND invitation_id="+invitation;
 const proofStatus=phase==="status" ? "BEGIN READ ONLY;":"";
 const status=proofStatus + `
SELECT jsonb_build_object(
 'organization_id',${tenant},'invitation_id',${invitation},
 'control_enabled',coalesce((SELECT enabled FROM ${control} WHERE singleton),false),
 'exact_guard_active',(${guardCheck}),
 'exact_selection',EXISTS(SELECT FROM ${registry} WHERE ${match}),
 'selected_elsewhere',EXISTS(SELECT FROM ${registry} WHERE NOT (${match})),
 'invitation', (SELECT jsonb_build_object('status',i.status,'ends_at',i.ends_at,'no_email',i.sent_at IS NULL)
    FROM ${invitationTable} i WHERE i.id=${invitation} AND i.organization_id=${tenant} AND i.email=${email}),
 'proof_reserved',EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_proofs WHERE ${match} AND reserved_at IS NOT NULL),
 'account_count',(SELECT count(*) FROM auth.users WHERE lower(btrim(email))=${email})
) AS admission;
COMMIT;
`;
 if(phase==="status")return status;
 const begin="BEGIN;\nSET LOCAL search_path=pg_catalog;\nSET LOCAL lock_timeout='3s';\n";
 if(phase==="close")return begin+`
DO $adm04$
BEGIN
 PERFORM FROM ${control} WHERE singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ADM04_ADMISSION_CONTROL_UNAVAILABLE'; END IF;
 IF EXISTS(SELECT FROM ${registry} WHERE NOT (${match}))
 THEN RAISE EXCEPTION 'ADM04_ADMISSION_SCOPE_MISMATCH'; END IF;
 IF EXISTS(SELECT FROM ${control} WHERE enabled) AND NOT EXISTS(SELECT FROM ${registry} WHERE ${match})
 THEN RAISE EXCEPTION 'ADM04_ADMISSION_SCOPE_MISSING'; END IF;
 UPDATE ${control} SET enabled=false WHERE singleton;
END
$adm04$;
`+status;
 const invitationEligibility=` IF NOT EXISTS(
  SELECT FROM ${invitationTable} i
  JOIN public.organizations o ON o.id=i.organization_id AND o.owner_user_id=i.invited_by
  JOIN public.organization_members m ON m.organization_id=o.id AND m.user_id=o.owner_user_id
  JOIN public.canonical_tenant_seats s ON s.organization_id=o.id
  WHERE i.id=${invitation} AND o.id=${tenant} AND o.owner_user_id=${owner} AND i.email=${email}
   AND i.status='pending' AND i.intended_role='member'
   AND i.sent_at IS NULL AND i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.invited_user_id IS NULL
   AND i.expires_at>statement_timestamp() AND i.ends_at>statement_timestamp()
   AND i.ends_at<=statement_timestamp()+interval '${boundedMinutes} minutes'
   AND m.role IN ('owner','tenant_owner') AND m.status='active'
   AND m.suspended_at IS NULL AND m.revoked_at IS NULL AND m.starts_at<=statement_timestamp()
   AND (m.ends_at IS NULL OR m.ends_at>statement_timestamp())
   AND s.seats_reserved>=1 AND s.seats_used+s.seats_reserved<=s.seats_limit
 ) OR EXISTS(SELECT FROM auth.users WHERE lower(btrim(email))=${email})
   OR EXISTS(SELECT FROM p6one_admin_invite_claim.pre_auth_proofs WHERE ${match})
 THEN RAISE EXCEPTION 'ADM04_ADMISSION_INVITATION_NOT_ELIGIBLE' USING ERRCODE='22023'; END IF;`;
 if(phase==="rearm"){
  const prior=uuidLiteral(previousInvitationId);
  if(prior===invitation)throw new Error("Les deux invitations doivent être distinctes.");
  const priorMatch="organization_id="+tenant+" AND invitation_id="+prior;
  return begin+`
DO $adm04$
BEGIN
 PERFORM FROM ${control} WHERE singleton AND NOT enabled FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ADM04_ADMISSION_MUST_START_CLOSED'; END IF;
 IF NOT (${guardCheck}) THEN RAISE EXCEPTION 'ADM04_ADMISSION_EXACT_GUARD_REQUIRED' USING ERRCODE='42501'; END IF;
 PERFORM FROM ${registry} WHERE singleton AND ${priorMatch} FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ADM04_ADMISSION_PREVIOUS_SCOPE_MISMATCH'; END IF;
 IF NOT EXISTS(
  SELECT FROM ${invitationTable} i
  JOIN p6one_admin_invite_claim.pre_auth_proofs proof ON proof.invitation_id=i.id AND proof.organization_id=i.organization_id
  WHERE i.id=${prior} AND i.organization_id=${tenant} AND i.invited_by=${owner} AND i.email=${email}
   AND i.status='revoked' AND i.intended_role='member' AND i.revoked_at IS NOT NULL
   AND i.sent_at IS NULL AND i.accepted_at IS NULL AND i.invited_user_id IS NULL
   AND proof.issuer_id=${owner} AND proof.recipient_email=${email}
   AND proof.reserved_at IS NULL AND proof.auth_request_id IS NULL
 ) OR EXISTS(
  SELECT FROM p6one_admin_invite_claim.proofs WHERE organization_id=${tenant} AND invitation_id IN (${prior},${invitation})
 ) OR (
  SELECT count(DISTINCT action_key) FROM public.canonical_audit_events
  WHERE organization_id=${tenant} AND target_id=${prior} AND actor_user_id=${owner}
   AND target_type='invitation' AND result='success'
   AND action_key IN ('admin.create_invitation','admin.invitation_pre_auth.issue','admin.cancel_invitation')
 )<>3
 THEN RAISE EXCEPTION 'ADM04_ADMISSION_PREVIOUS_INVITATION_NOT_CLEAN' USING ERRCODE='22023'; END IF;
${invitationEligibility}
 UPDATE ${registry} SET invitation_id=${invitation} WHERE singleton AND ${priorMatch};
END
$adm04$;
`+status;
 }
 if(phase!=="open")throw new Error("Phase inconnue. Utiliser status, open, close ou rearm.");
 return begin+`
DO $adm04$
BEGIN
 PERFORM FROM ${control} WHERE singleton AND NOT enabled FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ADM04_ADMISSION_MUST_START_CLOSED'; END IF;
 IF NOT (${guardCheck}) THEN RAISE EXCEPTION 'ADM04_ADMISSION_EXACT_GUARD_REQUIRED' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT FROM ${registry} WHERE NOT (${match}))
 THEN RAISE EXCEPTION 'ADM04_ADMISSION_SCOPE_MISMATCH'; END IF;
${invitationEligibility}
 INSERT INTO ${registry}(organization_id,invitation_id) VALUES(${tenant},${invitation})
 ON CONFLICT(singleton) DO NOTHING;
 UPDATE ${control} SET enabled=true WHERE singleton;
END
$adm04$;
`+status;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [phase,invitationId,previousInvitationId,...extra]=process.argv.slice(2);
 if(extra.length||(phase==="rearm")!==(previousInvitationId!==undefined))
  throw new Error("Usage: node scripts/admin-adm04-hosted-admission-control.mjs status|open|close INVITATION_UUID or rearm NEW_UUID PREVIOUS_UUID");
 process.stdout.write(invitationAdmissionSql(phase,invitationId,hostedScope,previousInvitationId));
}
