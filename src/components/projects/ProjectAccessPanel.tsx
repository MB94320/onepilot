"use client";

import { useState } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  HrStatusBadge,
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import ActionMenu from "@/components/ui/ActionMenu";
import { GoldenBlock } from "@/components/golden/GoldenPage";
import type { GoldenColumn } from "@/components/golden/GoldenTable";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { P6Button } from "@/components/p6/P6Primitives";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Supabase rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;
const supabase = createClient();

export default function ProjectAccessPanel({
  organizationId,
  projectId,
  employees,
  grants,
  onSaved,
}: {
  organizationId: string;
  projectId: string;
  employees: AnyRow[];
  grants: AnyRow[];
  onSaved: () => void;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const [externalName, setExternalName] = useState("");
  const [externalEmail, setExternalEmail] = useState("");
  const [level, setLevel] = useState("view");
  const [scopes, setScopes] = useState<string[]>([
    "cockpit",
    "planning",
    "team",
    "quality",
    "finance",
  ]);
  const [error, setError] = useState("");
  const employeeMap = new Map(employees.map((row) => [String(row.id), row]));
  const scopeLabels: Record<string, string> = {
    cockpit: "Cockpit",
    planning: "Planning & WBS",
    team: "Équipe & compétences",
    quality: "Qualité",
    finance: "Finance & performance",
  };

  async function addGrant() {
    if (!employeeId && !externalEmail.trim()) {
      setError("Sélectionnez une ressource ou renseignez une adresse e-mail.");
      return;
    }
    const email = externalEmail.trim().toLowerCase();
    const payload = {
      organization_id: organizationId,
      project_id: projectId,
      employee_id: employeeId || null,
      external_name: externalName || null,
      external_email: email || null,
      access_level: level,
      scopes,
      archived_at: null,
      updated_at: new Date().toISOString(),
    };
    const existing = grants.find((row) =>
      employeeId
        ? String(row.employee_id) === employeeId
        : email && String(row.external_email || "").toLowerCase() === email,
    );
    const result = existing
      ? await (supabase.from("project_access_grants" as never) as DynamicValue)
          .update(payload)
          .eq("organization_id", organizationId)
          .eq("id", existing.id)
      : await (
          supabase.from("project_access_grants" as never) as DynamicValue
        ).insert(payload);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    setEmployeeId("");
    setExternalName("");
    setExternalEmail("");
    setError("");
    onSaved();
  }

  async function revoke(row: AnyRow) {
    const result = await (
      supabase.from("project_access_grants" as never) as DynamicValue
    )
      .update({
        archived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("organization_id", organizationId)
      .eq("id", row.id);
    if (result.error) setError(result.error.message);
    else onSaved();
  }

  const activeGrants = grants.filter((row) => !row.archived_at);
  const columns: GoldenColumn<AnyRow>[] = [
    {
      key: "user",
      label: "Utilisateur",
      value: (row) => {
        const employee = employeeMap.get(String(row.employee_id));
        return employee?.full_name || row.external_name || "Utilisateur invité";
      },
    },
    {
      key: "email",
      label: "E-mail",
      value: (row) => {
        const employee = employeeMap.get(String(row.employee_id));
        return (
          employee?.professional_email ||
          employee?.email ||
          row.external_email ||
          "—"
        );
      },
    },
    {
      key: "level",
      label: "Droit",
      value: (row) => row.access_level,
      render: (row) => (
        <HrStatusBadge
          status={
            row.access_level === "admin"
              ? "completed"
              : row.access_level === "edit"
                ? "in_progress"
                : "planned"
          }
          label={
            row.access_level === "admin"
              ? "Administration"
              : row.access_level === "edit"
                ? "Modification"
                : "Lecture"
          }
        />
      ),
    },
    {
      key: "scope",
      label: "Périmètre",
      value: (row) =>
        (row.scopes || [])
          .map((scope: string) => scopeLabels[scope] || scope)
          .join(", "),
    },
    {
      key: "origin",
      label: "Origine",
      value: (row) =>
        row.employee_id ? "Ressource interne" : "Accès autonome",
    },
  ];

  return (
    <div className="space-y-5">
      <GoldenBlock
        semantic="information"
        icon={ShieldCheck}
        title="Droits d’accès et travail partagé"
        subtitle="Donner un accès ciblé au projet sans ouvrir toute l’organisation ; la lecture et la modification restent indépendantes par périmètre."
      >
        <div className="grid gap-4 lg:grid-cols-4">
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Ressource ONEPILOT
            </span>
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              <option value="">Accès externe ou module RH absent</option>
              {employees
                .slice()
                .sort((a, b) =>
                  String(a.full_name || "").localeCompare(
                    String(b.full_name || ""),
                    "fr",
                  ),
                )
                .map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.full_name || employee.employee_number}
                  </option>
                ))}
            </select>
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nom externe
            </span>
            <input
              value={externalName}
              onChange={(event) => setExternalName(event.target.value)}
              className={`${hrInputClassName} mt-1 w-full`}
              placeholder="Nom et prénom"
            />
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              E-mail externe
            </span>
            <input
              type="email"
              value={externalEmail}
              onChange={(event) => setExternalEmail(event.target.value)}
              className={`${hrInputClassName} mt-1 w-full`}
              placeholder="nom@entreprise.fr"
            />
          </label>
          <label>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Niveau d’accès
            </span>
            <select
              value={level}
              onChange={(event) => setLevel(event.target.value)}
              className={`${hrSelectClassName} mt-1 w-full`}
            >
              <option value="view">Lecture</option>
              <option value="edit">Modification</option>
              <option value="admin">Administration du projet</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(scopeLabels).map(([scope, label]) => (
            <label
              key={scope}
              className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-semibold ${scopes.includes(scope) ? "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200" : "border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"}`}
            >
              <input
                type="checkbox"
                checked={scopes.includes(scope)}
                onChange={() =>
                  setScopes((current) =>
                    current.includes(scope)
                      ? current.filter((item) => item !== scope)
                      : [...current, scope],
                  )
                }
                className="mr-2"
              />
              {label}
            </label>
          ))}
        </div>
        {error && (
          <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 dark:bg-rose-950/35 dark:text-rose-300">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <P6Button
            type="button"
            onClick={() => void addGrant()}
            variant="primary"
          >
            <Plus className="h-4 w-4" />
            Ajouter l’accès
          </P6Button>
        </div>
      </GoldenBlock>
      <P6DataTable
          label="Utilisateurs autorisés"
          rows={activeGrants}
          columns={columns}
          canExport={false}
          actions={(row) => (
            <ActionMenu
              label={String(
                row.external_name ||
                  row.external_email ||
                  row.employee_id ||
                  "l’accès",
              )}
              onArchive={() => revoke(row)}
            />
          )}
        />
    </div>
  );
}
