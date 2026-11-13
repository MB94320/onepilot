import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const sources = [
  {
    file: 'P6ONE_V18_LOT6B_CANDIDATE.sql',
    sha256: '701b568c49ff7e7c589d29bb3eefd4b61ff238d44680749cf7adec50b84e01a5',
    ranges: [[4, 5], [7, 7], [33, 49], [83, 87], [93, 93], [99, 105], [118, 130], [206, 218]],
  },
  {
    file: 'P6ONE_V18_ATLAS_QUALITY_READ_PROJECTIONS_DRY_RUN.sql',
    sha256: '8c3ef369756a38c024cc6e752c5c6d218424e7dce3e6d2be0aa7f5be57222ca0',
    ranges: [[11, 24], [26, 142], [144, 145], [148, 176], [178, 180]],
  },
];

const preflight = `DO $demo_project_quality_preflight$
BEGIN
 IF to_regprocedure('public.p6one_authorization_decision(uuid,text,text,text,uuid)') IS NULL
 OR to_regprocedure('public.p6one_authorize(uuid,text,text,text,uuid)') IS NULL THEN
  RAISE EXCEPTION 'DEMO_PROJECT_QUALITY_CANONICAL_AUTHORITY_MISSING';
 END IF;
 IF to_regnamespace('p6one_delivery') IS NOT NULL
 OR to_regprocedure('public.p6_project_record_detail(uuid,uuid)') IS NOT NULL
 OR to_regprocedure('public.p6_project_requirement_detail(uuid,uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'DEMO_PROJECT_QUALITY_REQUIRES_ABSENT_PROJECTIONS';
 END IF;
END;
$demo_project_quality_preflight$;`;

const quarantine = `ALTER TABLE p6one_delivery.gate_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_delivery.gate_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE p6one_delivery.delivery_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SCHEMA p6one_delivery FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.p6_project_record_detail(uuid,uuid), public.p6_project_requirement_detail(uuid,uuid) FROM PUBLIC, anon, authenticated, service_role;`;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Assemble les définitions vérifiées. La transaction et l’identité de la cible appartiennent à l’appelant. */
export function demo360ProjectQualityPackage() {
  const fragments = sources.flatMap(({file, sha256: expected, ranges}) => {
    const bytes = readFileSync(new URL(`../docs/p6one-v18/candidates/${file}`, import.meta.url));
    if (sha256(bytes) !== expected) throw new Error(`Empreinte du candidat Projet et Qualité modifiée (${file}).`);
    const lines = bytes.toString('utf8').split(/\r?\n/);
    return ranges.map(([first, last]) => {
      const text = `${lines.slice(first - 1, last).join('\n')}\n`;
      return {file, first, last, sourceSha256: expected, sha256: sha256(text), text};
    });
  });
  const sql = [preflight, ...fragments.map(fragment => fragment.text), quarantine].join('\n');
  return {sql, sha256: sha256(sql), fragments: fragments.map(({file, first, last, sourceSha256, sha256}) => ({file, first, last, sourceSha256, sha256}))};
}
