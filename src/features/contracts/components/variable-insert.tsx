"use client";

import { BUILTIN_VARIABLES } from "@/features/templates/variables";

type VariableOption = { key: string; label: string };

export function VariableInsert({
  variables,
  onInsert,
  selectId = "variable-insert",
}: {
  variables: VariableOption[];
  onInsert: (token: string) => void;
  selectId?: string;
}) {
  const options = [
    ...BUILTIN_VARIABLES.map((variable) => ({ key: variable.key, label: variable.label })),
    ...variables.filter((variable) => !BUILTIN_VARIABLES.some((item) => item.key === variable.key)),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={selectId} className="text-sm text-ink-muted">
        Insert field
      </label>
      <select
        id={selectId}
        className="h-10 min-w-0 max-w-full rounded-[var(--radius-md)] border border-line bg-paper-raised px-2 text-sm"
        defaultValue=""
        onChange={(event) => {
          const key = event.target.value;
          if (!key) return;
          onInsert(`{{${key}}}`);
          event.target.value = "";
        }}
      >
        <option value="">Choose a field…</option>
        {options.map((variable) => (
          <option key={variable.key} value={variable.key}>
            {variable.label} ({`{{${variable.key}}}`})
          </option>
        ))}
      </select>
    </div>
  );
}
