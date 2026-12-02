import { pulseCapacityReply } from './pulseOperationalAnswer.ts';
import type { PulseBusinessReply } from './pulseFinanceAnswer.ts';
import type { StaffingCapacityTotals } from '../projects/staffingCapacityTotals.ts';
import { formatP6Date } from '../p6-ui/formatters.ts';

type SourceFailure = 'restricted' | 'unavailable';
export type SkillAssignmentPair = { needId: string; resourceId: string };
export type SkillMatchProjection = {
  staffing_need_id: string | null;
  employee_id: string | null;
  required_skill_count: number | null;
  matched_skill_count: number | null;
  unknown_skill_count: number | null;
};

export const skillPairKey = ({needId, resourceId}: SkillAssignmentPair) => needId + ':' + resourceId;

export function summarizeStaffingSkills(needCount: number, pairs: readonly SkillAssignmentPair[], rows: readonly SkillMatchProjection[]) {
  const relevant = new Set(pairs.map(skillPairKey));
  const seen = new Set<string>();
  let met = 0;
  let gap = 0;
  let withoutRequirement = 0;
  for (const row of rows) {
    if (!row.staffing_need_id || !row.employee_id) return null;
    const key = skillPairKey({ needId: row.staffing_need_id, resourceId: row.employee_id });
    if (!relevant.has(key) || seen.has(key)) return null;
    seen.add(key);
    const count = (value: number | null): value is number => value !== null && Number.isSafeInteger(value) && value >= 0;
    const { required_skill_count: required, matched_skill_count: matched, unknown_skill_count: unknown } = row;
    if (!count(required) || !count(matched) || !count(unknown) || matched + unknown > required) return null;
    if (required === 0) withoutRequirement++;
    else if (matched === required) met++;
    else if (matched + unknown < required) gap++;
  }
  return { needCount, pairs: relevant.size, met, gap, withoutRequirement,
    unproven: relevant.size - met - gap - withoutRequirement };
}

export function pulseSkillWorkloadReply({ language, organization, tenantSlug, project, from, to, capacity, skills }: {
  language: 'FR' | 'EN';
  organization: string;
  tenantSlug: string;
  project: { id: string; code: string };
  from: string;
  to: string;
  capacity: StaffingCapacityTotals | SourceFailure;
  skills: NonNullable<ReturnType<typeof summarizeStaffingSkills>> | SourceFailure;
}): PulseBusinessReply {
  const en = language === 'EN';
  const locale = en ? 'en' : 'fr';
  const dates = formatP6Date(from, { locale }) + ' – ' + formatP6Date(to, { locale });
  const tenantPath = '/' + encodeURIComponent(tenantSlug);
  const links: PulseBusinessReply['links'] = [];
  const lines = [organization + ' · ' + project.code + ' · ' + dates];
  let measured = false;

  if (capacity === 'restricted') lines.push(en ? 'Workload: access denied.' : 'Charge : accès refusé.');
  else if (capacity === 'unavailable') lines.push(en ? 'Workload: source unavailable.' : 'Charge : source indisponible.');
  else {
    const load = pulseCapacityReply({ language, organization, tenantPath, project, metrics: capacity });
    lines.push(...load.answer.split('\n').slice(1));
    links.push(...load.links);
    measured = load.status === 'answered';
  }

  if (skills === 'restricted') lines.push(en ? 'Skills: access denied.' : 'Compétences : accès refusé.');
  else if (skills === 'unavailable') lines.push(en ? 'Skills: source unavailable.' : 'Compétences : source indisponible.');
  else {
    const path = tenantPath + '/projects/' + encodeURIComponent(project.id) + '/ressources?resource_projection=skills';
    links.push({ href: path, label: en ? 'Project required skills' : 'Compétences requises du projet' });
    if (!skills.needCount) lines.push(en
      ? 'No readable open or partially staffed need overlaps these dates.'
      : 'Aucun besoin ouvert ou partiellement pourvu lisible sur ces dates.');
    else if (!skills.pairs) lines.push(en
      ? 'Readable needs exist. No eligible assignment linked to one of them overlaps these dates.'
      : 'Des besoins sont lisibles. Aucune affectation éligible liée à ces besoins ne recouvre ces dates.');
    else {
      lines.push(en
        ? `${skills.needCount} readable need(s), ${skills.pairs} distinct need–assignment pair(s). ${skills.met} meet all required levels, ${skills.gap} have a confirmed level gap, ${skills.unproven} lack evidence, and ${skills.withoutRequirement} have no requirement in the projection.`
        : `${skills.needCount} besoin(s) lisible(s), ${skills.pairs} couple(s) distinct(s) besoin–ressource affectée. ${skills.met} couvrent tous les niveaux requis, ${skills.gap} ont un écart de niveau confirmé, ${skills.unproven} manquent de preuve et ${skills.withoutRequirement} n’ont pas d’exigence dans la projection.`);
      measured ||= skills.met + skills.gap > 0;
    }
  }

  lines.push(en
    ? 'Skill coverage uses validated assessments for assigned resources. Planned hours do not prove skill coverage or actual hours worked.'
    : 'La couverture utilise les évaluations validées des ressources affectées. Les heures planifiées ne prouvent ni le niveau de compétence ni les heures réalisées.');
  return { status: measured ? 'answered' : 'insufficient', answer: lines.join('\n'), links };
}
