"use client";

import { P6Button } from "@/components/p6/P6Primitives";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mutateProjectRecord } from "@/lib/projects/projectMutations";
import {
  hrInputClassName,
  hrSelectClassName,
} from "@/components/hr/HrReferenceUi";
import { GoldenSpecializedGrid } from "@/components/golden/GoldenSpecializedGrid";
import { GoldenDrawer } from "@/components/golden/GoldenPage";
import { GoldenFormActions, GoldenFormError } from "@/components/golden/GoldenForms";
import { useP6CanonicalDirtyGuard } from "@/components/p6/useP6DirtyGuard";
import { useP6Tenant } from "@/components/p6/P6TenantContext";
import Link from "next/link";
import {qualityReferenceOptions} from '@/lib/business/taxonomies';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Dynamic Supabase rows bridge legacy and canonical schemas.
type DynamicValue = any;
type AnyRow = Record<string, DynamicValue>;
const supabase = createClient();

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" }),
  );
}

export default function ProjectSkillRequirementsForm({
  canSave = false,
  organizationId,
  projectId,
  library,
  initialRows,
  onClose,
  onSaved,
}: {
  canSave?: boolean;
  organizationId: string;
  projectId: string;
  library: AnyRow[];
  initialRows: AnyRow[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const tenant = useP6Tenant();
  const sortedLibrary = useMemo(
    () =>
      library
        .slice()
        .sort(
          (a, b) =>
            String(a.family || "").localeCompare(String(b.family || ""), "fr", {
              sensitivity: "base",
            }) ||
            String(a.category || "").localeCompare(
              String(b.category || ""),
              "fr",
              { sensitivity: "base" },
            ) ||
            String(a.name || "").localeCompare(String(b.name || ""), "fr", {
              sensitivity: "base",
            }),
        ),
    [library],
  );
  const initial = (row?: AnyRow) => {
    const selected =
      sortedLibrary.find(
        (skill) => String(skill.id) === String(row?.skill_id),
      ) || sortedLibrary.find((skill) => skill.name === row?.skill_name);
    return {
      ...row,
      chapter:
        selected?.family ||
        row?.skill_chapter ||
        String(row?.skill_family || "")
          .split("/")[0]
          ?.trim() ||
        sortedLibrary[0]?.family ||
        "",
      subchapter:
        selected?.category ||
        row?.skill_subchapter ||
        String(row?.skill_family || "")
          .split("/")[1]
          ?.trim() ||
        "",
      skill_id: selected?.id || row?.skill_id || "",
      skill_name: selected?.name || row?.skill_name || "",
      required_level: Number(row?.required_level ?? 2),
      minimum_people: Number(row?.minimum_people ?? 1),
      importance: row?.importance || "required",
      planned_hours: Number(row?.planned_hours ?? 0),
      justification: row?.justification || "",
    };
  };
  const [rows, setRows] = useState<AnyRow[]>(
    initialRows.length ? initialRows.map(initial) : [initial()],
  );
  const [saving, setSaving] = useState(false);
  const [originalRows] = useState(rows);
  const dirty = JSON.stringify(rows) !== JSON.stringify(originalRows);
  const { canDiscard, confirmation } = useP6CanonicalDirtyGuard(dirty, saving);
  const cancel = () => { void canDiscard().then(allowed => { if (allowed) onClose(); }); };
  const [error, setError] = useState("");
  const chapters = unique(
    sortedLibrary.map((skill) => String(skill.family || "")),
  );
  const update = (index: number, patch: AnyRow) =>
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    );

  async function save() {
    if (!canSave) return;
    const validRows = rows.filter((row) => row.skill_id && row.skill_name);
    if (!validRows.length) {
      setError("Sélectionnez au moins une compétence du référentiel.");
      return;
    }
    setSaving(true);
    setError("");
    for (const row of validRows) {
      const selected = sortedLibrary.find(
        (skill) => String(skill.id) === String(row.skill_id),
      );
      if (!selected) continue;
      const payload = {
        organization_id: organizationId,
        project_id: projectId,
        skill_id: selected.id,
        skill_code: selected.code,
        skill_name: selected.name,
        skill_family: `${selected.family} / ${selected.category}`,
        skill_chapter: selected.family,
        skill_subchapter: selected.category,
        required_level: Number(row.required_level),
        minimum_people: Number(row.minimum_people),
        importance: row.importance,
        planned_hours: Number(row.planned_hours),
        justification: row.justification || null,
        updated_at: new Date().toISOString(),
      };
      if (row.id) {
        try {
          const patch = Object.fromEntries(
            Object.entries(payload).filter(
              ([key]) => !["organization_id", "project_id", "updated_at"].includes(key),
            ),
          );
          await mutateProjectRecord({orgId:organizationId,projectId,recordId:String(row.id),table:"project_skill_requirements",operation:"modify",patch});
        } catch (error) {
          setError(error instanceof Error ? error.message : "SERVER_MUTATION_REJECTED");
          setSaving(false);
          return;
        }
      } else {
        const result = await (supabase.from("project_skill_requirements" as never) as DynamicValue).insert(payload);
        if (result.error) {
          setError(result.error.message);
          setSaving(false);
          return;
        }
      }
    }
    const retainedIds = new Set(
      validRows.map((row) => String(row.id || "")).filter(Boolean),
    );
    const removedIds = initialRows
      .map((row) => String(row.id || ""))
      .filter((id) => id && !retainedIds.has(id));
    for (const recordId of removedIds) {
      try {
        await mutateProjectRecord({orgId:organizationId,projectId,recordId,table:"project_skill_requirements",operation:"archive"});
      } catch (error) {
        setError(error instanceof Error ? error.message : "SERVER_MUTATION_REJECTED");
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    onSaved();
    onClose();
  }

  return (
    <GoldenDrawer title="Besoins en compétences du projet" subtitle="Référentiel unique RH/Projets : chapitre, sous-chapitre et compétence sont liés en cascade." onClose={cancel} maxWidthClassName="max-w-5xl" bodyClassName="overflow-x-hidden" footer={<GoldenFormActions onCancel={cancel} onSave={() => void save()} saving={saving} disabled={!canSave || !dirty} />}>
        <p className="text-sm text-slate-600 dark:text-slate-300">Ces lignes décrivent les compétences et la charge requises par le projet, pas les compétences possédées par une personne ni une affectation. Les évaluations des ressources restent dans leur matrice de compétences ; la couverture du besoin se vérifie ensuite avec les ressources affectées.</p>
        {tenant.allowedModules.includes('resources') && <Link href={`/${organizationId}/rh/competences`} className="text-sm text-indigo-700 underline dark:text-indigo-300">Consulter la matrice des compétences des ressources</Link>}
        {!canSave && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">Vous pouvez consulter les besoins, mais votre accès actuel ne permet pas de les enregistrer. Contactez un administrateur de votre organisation si cet accès est nécessaire.</p>}
        <GoldenSpecializedGrid label="Besoins en compétences du projet" variant="editable-grid" minWidthClassName="min-w-[1900px]">
            <thead className="sticky top-0 z-40 bg-sky-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-600 dark:text-slate-200">
              <tr>
                {[
                  "Chapitre",
                  "Sous-chapitre",
                  "Compétence",
                  "Niveau requis",
                  "Effectif",
                  "Importance",
                  "Charge (h)",
                  "Justification",
                  "Actions",
                ].map((label, index) => (
                  <th
                    key={label}
                    className={`whitespace-nowrap border-b border-slate-200 px-3 py-3 text-left ${index === 0 ? "sticky left-0 z-50 w-[220px] bg-sky-50 dark:bg-slate-600" : ""}`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const subchapters = unique(
                  sortedLibrary
                    .filter((skill) => skill.family === row.chapter)
                    .map((skill) => String(skill.category || "")),
                );
                const skills = sortedLibrary.filter(
                  (skill) =>
                    skill.family === row.chapter &&
                    skill.category === row.subchapter,
                );
                return (
                  <tr
                    key={row.id || index}
                    className="hover:bg-indigo-50/35 dark:hover:bg-indigo-900/20"
                  >
                    <td className="sticky left-0 z-30 w-[220px] border-b border-slate-100 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-700">
                      <select
                        value={row.chapter}
                        onChange={(event) => {
                          const chapter = event.target.value;
                          const subchapter =
                            unique(
                              sortedLibrary
                                .filter((skill) => skill.family === chapter)
                                .map((skill) => String(skill.category || "")),
                            )[0] || "";
                          update(index, {
                            chapter,
                            subchapter,
                            skill_id: "",
                            skill_name: "",
                          });
                        }}
                        className={`${hrSelectClassName} w-full`}
                      >
                        <option value="">Sélectionner</option>
                        {chapters.map((chapter) => (
                          <option key={chapter} value={chapter}>
                            {chapter}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-[240px] border-b border-slate-100 px-3 py-2 dark:border-slate-600">
                      <select
                        value={row.subchapter}
                        onChange={(event) =>
                          update(index, {
                            subchapter: event.target.value,
                            skill_id: "",
                            skill_name: "",
                          })
                        }
                        className={`${hrSelectClassName} w-full`}
                      >
                        <option value="">Sélectionner</option>
                        {subchapters.map((subchapter) => (
                          <option key={subchapter} value={subchapter}>
                            {subchapter}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="w-[360px] border-b border-slate-100 px-3 py-2 dark:border-slate-600">
                      <select
                        value={row.skill_id}
                        onChange={(event) => {
                          const selected = sortedLibrary.find(
                            (skill) => String(skill.id) === event.target.value,
                          );
                          update(index, {
                            skill_id: selected?.id || "",
                            skill_name: selected?.name || "",
                            skill_code: selected?.code || "",
                          });
                        }}
                        className={`${hrSelectClassName} w-full`}
                      >
                        <option value="">Sélectionner une compétence</option>
                        {skills.map((skill) => (
                          <option key={skill.id} value={skill.id}>
                            {skill.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2">
                      <select
                        value={row.required_level}
                        onChange={(event) =>
                          update(index, {
                            required_level: Number(event.target.value),
                          })
                        }
                        className={`${hrSelectClassName} w-28`}
                      >
                        {[0, 1, 2, 3, 4].map((level) => (
                          <option key={level} value={level}>
                            {level}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2">
                      <input
                        type="number"
                        min="1"
                        value={row.minimum_people}
                        onChange={(event) =>
                          update(index, {
                            minimum_people: Number(event.target.value),
                          })
                        }
                        className={`${hrInputClassName} w-24`}
                      />
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2">
                      <select
                        value={row.importance}
                        onChange={(event) =>
                          update(index, { importance: event.target.value })
                        }
                        className={`${hrSelectClassName} w-40`}
                      >
                        {qualityReferenceOptions('skill_requirement_importance').map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.planned_hours}
                        onChange={(event) =>
                          update(index, {
                            planned_hours: Number(event.target.value),
                          })
                        }
                        className={`${hrInputClassName} w-28`}
                      />
                    </td>
                    <td className="min-w-80 border-b border-slate-100 px-3 py-2">
                      <input
                        value={row.justification}
                        onChange={(event) =>
                          update(index, { justification: event.target.value })
                        }
                        className={`${hrInputClassName} w-full`}
                        placeholder="Pourquoi cette compétence est-elle nécessaire ?"
                      />
                    </td>
                    <td className="border-b border-slate-100 px-3 py-2">
                      <P6Button
                        type="button"
                        onClick={() =>
                          setRows((current) =>
                            current.filter((_, rowIndex) => rowIndex !== index),
                          )
                        }
                        variant="danger"
                        title="Retirer la ligne"
                      >
                        <Trash2 className="h-4 w-4" />
                      </P6Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </GoldenSpecializedGrid>
        <P6Button
          type="button"
          onClick={() => setRows((current) => [...current, initial()])}
          variant="secondary" className="mt-4"
        >
          <Plus className="h-4 w-4" />
          Ajouter une compétence
        </P6Button>
        {error && <GoldenFormError>{error}</GoldenFormError>}
    {confirmation}</GoldenDrawer>
  );
}
