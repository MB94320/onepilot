import {NextResponse} from 'next/server';
import {pilotageReadAuthority} from '@/lib/pilotage/authorization';
import {objectiveMeasurementHistory, objectiveMeasurementHistoryLimit, objectiveMeasurementIdPattern, objectiveMeasurementSelection} from '@/lib/pilotage/objectiveMeasurementHistory';
import {pilotageRowsForProject, readPilotageProjectScope} from '@/lib/pilotage/projectScope';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';

const headers = {'Cache-Control': 'private, no-store', Vary: 'Cookie'};
const measurementColumns = 'id,measured_on,measured_value,target_value,confidence_percent,source_module,source_reference:source_snapshot->>reference,source_period:source_snapshot->>period,source_unit:source_snapshot->>unit,management_comment';
const failure = (status: number) => NextResponse.json({ok: false}, {status, headers});

export async function GET(request: Request, {params}: {params: Promise<{orgId: string; objectiveId: string}>}) {
  try {
    const {orgId, objectiveId} = await params;
    if (!objectiveMeasurementIdPattern.test(objectiveId)) return failure(400);
    const search = new URL(request.url).searchParams;
    const project = readPilotageProjectScope(search);
    const measurement = objectiveMeasurementSelection(search);
    if (project && !project.projectId) return failure(400);
    if (measurement.requested && !measurement.id) return failure(400);

    const context = await getUiContext(orgId);
    const {organizationId} = await pilotageReadAuthority(orgId, async () => context);
    const db = await createClient();
    if (project?.projectId) {
      if (!context?.allowedModules.includes('projects')) return failure(403);
      const result = await db.from('project_projects').select('id')
        .eq('organization_id', organizationId).eq('id', project.projectId).maybeSingle();
      if (result.error) return failure(503);
      if (!result.data) return failure(404);
    }

    const objective = await db.from('pilotage_objectives').select('id,source_module,source_entity_id')
      .eq('organization_id', organizationId).eq('id', objectiveId).is('archived_at', null).maybeSingle();
    if (objective.error) return failure(503);
    if (!objective.data || (project && !pilotageRowsForProject([objective.data], 'objectives', project.projectId).length)) return failure(404);

    if (measurement.id) {
      const result = await db.from('pilotage_objective_measurements')
        .select(measurementColumns)
        .eq('organization_id', organizationId).eq('objective_id', objectiveId).eq('id', measurement.id).maybeSingle();
      if (result.error) return failure(503);
      if (!result.data) return failure(404);
      const exact = objectiveMeasurementHistory([result.data], 1);
      return exact.complete ? NextResponse.json(exact, {headers}) : failure(503);
    }

    const history = await db.from('pilotage_objective_measurements')
      .select(measurementColumns, {count: 'exact'})
      .eq('organization_id', organizationId).eq('objective_id', objectiveId)
      .order('measured_on', {ascending: false}).limit(objectiveMeasurementHistoryLimit);
    if (history.error) return failure(503);
    return NextResponse.json(objectiveMeasurementHistory(history.data ?? [], history.count), {headers});
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    return failure(code === 'AUTH_REQUIRED' ? 401 : code === 'PILOTAGE_READ_DENIED' || code === 'TENANT_DENIED' ? 403 : 503);
  }
}
