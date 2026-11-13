"use client";

import { P6FilterBar } from "@/components/p6/P6Primitives";
import { goldenDatasetSelectClassName } from "@/components/golden/GoldenPage";

import type { HrDirectoryEmployee } from "@/components/hr/HrDirectory";

export type HrDirectoryFiltersValue = {
  search: string;
  status: string;
  site: string;
  department: string;
  contract: string;
};

type HrDirectoryFiltersProps = {
  employees: HrDirectoryEmployee[];
  value: HrDirectoryFiltersValue;
  onChange: (value: HrDirectoryFiltersValue) => void;
  resultCount: number;
};

const selectClassName = goldenDatasetSelectClassName;

function getEmployeeSite(employee: HrDirectoryEmployee) {
  return employee.site_free_text || employee.site_name;
}

function getEmployeeDepartment(employee: HrDirectoryEmployee) {
  return employee.department_free_text || employee.department_name;
}

function uniqueValues(
  employees: HrDirectoryEmployee[],
  resolver: (employee: HrDirectoryEmployee) => string | null | undefined,
) {
  return Array.from(
    new Set(
      employees
        .map((employee) => resolver(employee))
        .filter(
          (value): value is string =>
            Boolean(value?.trim()),
        ),
    ),
  ).sort((firstValue, secondValue) =>
    firstValue.localeCompare(secondValue, "fr", {
      sensitivity: "base",
    }),
  );
}

export default function HrDirectoryFilters({
  employees,
  value,
  onChange,
  resultCount,
}: HrDirectoryFiltersProps) {
  const sites = uniqueValues(employees, getEmployeeSite);

  const departments = uniqueValues(
    employees,
    getEmployeeDepartment,
  );

  const contractTypes = uniqueValues(
    employees,
    (employee) => employee.contract_type_name,
  );

  const hasActiveFilters =
    value.search.trim().length > 0 ||
    value.status !== "all" ||
    value.site !== "all" ||
    value.department !== "all" ||
    value.contract !== "all";

  function updateFilter<K extends keyof HrDirectoryFiltersValue>(
    field: K,
    fieldValue: HrDirectoryFiltersValue[K],
  ) {
    onChange({
      ...value,
      [field]: fieldValue,
    });
  }

  function resetFilters() {
    onChange({
      search: "",
      status: "all",
      site: "all",
      department: "all",
      contract: "all",
    });
  }

  return (
    <P6FilterBar
      title="Périmètre d’analyse"
      search={value.search}
      onSearch={(search) => updateFilter("search", search)}
      resultCount={resultCount}
      totalCount={employees.length}
      active={hasActiveFilters}
      onReset={resetFilters}
    >
          <select
            aria-label="Statut des ressources"
            value={value.status}
            onChange={(event) =>
              updateFilter("status", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">Tous les statuts</option>
            <option value="draft">Brouillon</option>
            <option value="preboarding">
              Pré-intégration
            </option>
            <option value="probation">
              Période d’essai
            </option>
            <option value="active">Actif</option>
            <option value="suspended">Suspendu</option>
            <option value="notice_period">Préavis</option>
            <option value="departed">Sorti</option>
            <option value="archived">Archivé</option>
          </select>

          <select
            aria-label="Site des ressources"
            value={value.site}
            onChange={(event) =>
              updateFilter("site", event.target.value)
            }
            className={selectClassName}
          >
            <option value="all">Tous les sites</option>

            {sites.map((site) => (
              <option key={site} value={site}>
                {site}
              </option>
            ))}
          </select>

          <select
            aria-label="Service des ressources"
            value={value.department}
            onChange={(event) =>
              updateFilter(
                "department",
                event.target.value,
              )
            }
            className={selectClassName}
          >
            <option value="all">
              Tous les services
            </option>

            {departments.map((department) => (
              <option
                key={department}
                value={department}
              >
                {department}
              </option>
            ))}
          </select>

          <select
            aria-label="Contrat des ressources"
            value={value.contract}
            onChange={(event) =>
              updateFilter(
                "contract",
                event.target.value,
              )
            }
            className={selectClassName}
          >
            <option value="all">
              Tous les contrats
            </option>

            {contractTypes.map((contractType) => (
              <option
                key={contractType}
                value={contractType}
              >
                {contractType}
              </option>
            ))}
          </select>

    </P6FilterBar>
  );
}
