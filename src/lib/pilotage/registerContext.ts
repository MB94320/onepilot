export type PilotageRegisterWorkspace = {
  pilotage_view: string;
  pilotage_project: string;
  pilotage_layout: string;
  pilotage_objective: string;
  pilotage_measurement: string;
  pilotage_report: string;
  pilotage_create: string;
  pilotage_year: string;
  pilotage_origin: string;
  pilotage_objectives_view: string;
  pilotage_search: string;
  pilotage_status: string;
  pilotage_owner: string;
  pilotage_axis: string;
  pilotage_end: string;
};

/** Display-only Pilotage state that may safely survive navigation and reloads.
 * Form drafts and authority decisions are intentionally excluded. */
export const pilotageRegisterWorkspaceDefaults: PilotageRegisterWorkspace = {
  pilotage_view: "pilotage",
  pilotage_project: "",
  pilotage_layout: "cards",
  pilotage_objective: "",
  pilotage_measurement: "",
  pilotage_report: "",
  pilotage_create: "",
  pilotage_year: "",
  pilotage_origin: "",
  pilotage_objectives_view: "",
  pilotage_search: "",
  pilotage_status: "",
  pilotage_owner: "",
  pilotage_axis: "",
  pilotage_end: "",
};

export const emptyPilotageRegisterFilters = {
  pilotage_search: "",
  pilotage_status: "",
  pilotage_owner: "",
  pilotage_axis: "",
  pilotage_end: "",
};
