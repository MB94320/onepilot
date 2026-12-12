import assert from 'node:assert/strict';
import test from 'node:test';
import {readStaffingContractInputs, staffingContractInputsRpc, staffingPeopleWithVisibleSites} from '../../src/lib/hr/resourceStaffingContractInputs.ts';

const period = {from: '2026-11-01', to: '2026-11-30'};
const empty = {contracts: [], schedules: []};
type Rpc = Parameters<typeof readStaffingContractInputs>[3];

test('the dated projection supplies only the requested roster and merges duplicate schedules across batches', async () => {
  const ids = Array.from({length: 201}, (_, index) => String(index));
  const calls: string[][] = [];
  const rpc: Rpc = async args => {
    assert.equal(args.p_organization_id, 'nexa');
    assert.equal(args.p_from, period.from);
    assert.equal(args.p_to, period.to);
    calls.push(args.p_employee_ids);
    return {
      data: {
        organizationId: 'nexa', ...period, employeeIds: args.p_employee_ids,
        contracts: [{employee_id: args.p_employee_ids[0], activity_rate: 100}],
        schedules: [{id: 'schedule', monday_hours: 7}],
      }, error: null,
    };
  };
  const rows = await readStaffingContractInputs('nexa', [...ids, ids[0]], period, rpc, async () => assert.fail('legacy read'));
  assert.deepEqual(calls.map(batch => batch.length), [200, 1]);
  assert.deepEqual(rows.contracts.map(row => row.employee_id), ['0', '200']);
  assert.deepEqual(rows.schedules.map(row => row.id), ['schedule']);
});

test('a successful empty projection is distinct from an authorization denial', async () => {
  const success: Rpc = async () => ({data: {organizationId: 'nexa', ...period, employeeIds: ['employee'], ...empty}, error: null});
  const noFallback = async () => assert.fail('legacy read');
  assert.deepEqual(await readStaffingContractInputs('nexa', ['employee'], period, success, noFallback), empty);
  const denied = {code: '42501', message: staffingContractInputsRpc};
  const forbidden: Rpc = async () => ({data: null, error: denied});
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, forbidden, noFallback), error => error === denied);
});

test('only the exact missing RPC or the undated view uses the historic source', async () => {
  let reads = 0;
  const legacy = async () => {
    reads += 1;
    return {contracts: [{employee_id: 'employee', weekly_hours: 35}], schedules: []};
  };
  const missing: Rpc = async () => ({data: null, error: {code: 'PGRST202', message: 'Could not find public.' + staffingContractInputsRpc}});
  assert.equal((await readStaffingContractInputs('nexa', ['employee'], period, missing, legacy)).contracts[0].weekly_hours, 35);
  await readStaffingContractInputs('nexa', ['employee'], undefined, async () => assert.fail('undated RPC'), legacy);
  const other = {code: '42883', message: 'Could not find unrelated function'};
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, async () => ({data: null, error: other}), legacy), error => error === other);
  const foreign: Rpc = async () => ({data: {organizationId: 'orion', ...period, employeeIds: ['employee'], ...empty}, error: null});
  await assert.rejects(readStaffingContractInputs('nexa', ['employee'], period, foreign, legacy), /périmètre demandé/);
  assert.equal(reads, 2);
});

test('the dated projection preserves unknown calendars and emits a shared holiday once', async () => {
  const ids = Array.from({length: 201}, (_, index) => String(index));
  const holiday = {calendar_id: 'calendar', holiday_date: '2026-11-11', is_working_day: false};
  const rpc: Rpc = async args => ({
    data: {
      organizationId: 'nexa', ...period, employeeIds: args.p_employee_ids, ...empty,
      people: args.p_employee_ids.map(id => ({id, calendar_id: id === '0' ? null : 'calendar'})),
      holidays: [holiday],
    },
    error: null,
  });
  const result = await readStaffingContractInputs('nexa', ids, period, rpc, async () => assert.fail('legacy read'));
  assert.equal(result.calendarReferences?.people.length, 201);
  assert.deepEqual(result.calendarReferences?.people[0], {id: '0', calendar_id: null});
  assert.deepEqual(result.calendarReferences?.holidays, [holiday]);
});

test('the dated projection rejects holidays belonging to another calendar', async () => {
  const rpc: Rpc = async () => ({
    data: {
      organizationId: 'nexa', ...period, employeeIds: ['employee'], ...empty,
      people: [{id: 'employee', calendar_id: 'own'}],
      holidays: [{calendar_id: 'foreign', holiday_date: '2026-11-11', is_working_day: false}],
    },
    error: null,
  });
  await assert.rejects(
    readStaffingContractInputs('nexa', ['employee'], period, rpc, async () => assert.fail('legacy read')),
    /exceptions calendaires sont hors périmètre/,
  );
});

test('calendar roster preserves only the site and country already visible on the exact tenant resource',()=>{
  const roster=[
    {id:'exact',calendar_id:'canonical',arrival_date:'2026-01-01'},
    {id:'outside',calendar_id:'calendar-2'},
    {id:'ambiguous',calendar_id:'calendar-3'},
    {id:'missing',calendar_id:null},
  ];
  const visible=[
    {id:'exact',organization_id:'nexa',site_id:'paris',country_code:'FR',site:{country_code:'FR'},calendar_id:'wrong',arrival_date:'2000-01-01'},
    {id:'outside',organization_id:'orion',site_id:'outside-site'},
    {id:'ambiguous',organization_id:'nexa',site_id:'site-one'},
    {id:'ambiguous',organization_id:'nexa',site_id:'site-two'},
    {id:'additional',organization_id:'nexa',site_id:'additional-site'},
  ];
  assert.deepEqual(staffingPeopleWithVisibleSites('nexa',roster,visible),[
    {...roster[0],site_id:'paris',country_code:'FR',site:{country_code:'FR'}},
    ...roster.slice(1),
  ]);
  assert.deepEqual(staffingPeopleWithVisibleSites('nexa',roster,null),roster);
  assert.deepEqual(staffingPeopleWithVisibleSites('nexa',roster,[]),roster);
});
