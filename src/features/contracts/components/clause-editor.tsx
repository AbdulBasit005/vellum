"use client";

import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SnapshotClause } from "@/features/contracts/builder";
import { VariableInsert } from "@/features/contracts/components/variable-insert";

type VariableOption = { key: string; label: string };

export function ClauseEditorList({
  clauses,
  fieldErrors,
  variables,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  clauses: SnapshotClause[];
  fieldErrors?: Record<string, string>;
  variables: VariableOption[];
  onChange: (index: number, patch: Partial<SnapshotClause>) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  if (clauses.length === 0) {
    return <p className="text-sm text-ink-muted">No clauses yet. Add a clause to start the agreement.</p>;
  }

  return (
    <ol className="grid gap-3">
      {clauses.map((clause, index) => {
        const titleError = fieldErrors?.[`clause-${index}-title`];
        const bodyError = fieldErrors?.[`clause-${index}-body`];
        const sourceLabel =
          clause.source === "custom" ? "Custom" : clause.source === "body" ? "Template section" : "Template clause";
        return (
          <li key={clause.id} className="grid gap-3 border border-line bg-paper-raised p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <label className="flex min-h-10 min-w-0 items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={clause.enabled}
                  onChange={(event) => onChange(index, { enabled: event.target.checked })}
                />
                <span>
                  <span className="font-medium text-ink">
                    {index + 1}. {clause.title.trim() || "Untitled clause"}
                  </span>
                  <span className="mt-0.5 block text-ink-muted">{sourceLabel}</span>
                </span>
              </label>
              <div className="flex flex-wrap gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Move ${clause.title || "clause"} up`}
                  disabled={index === 0}
                  onClick={() => onMove(clause.id, -1)}
                >
                  Move up
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Move ${clause.title || "clause"} down`}
                  disabled={index === clauses.length - 1}
                  onClick={() => onMove(clause.id, 1)}
                >
                  Move down
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => onDuplicate(clause.id)}>
                  Duplicate
                </Button>
                {clause.source === "custom" ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => onRemove(clause.id)}>
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
            {clause.enabled ? (
              <div className="grid gap-3">
                <Field id={`clause-title-${clause.id}`} label="Title" error={titleError}>
                  <Input
                    id={`clause-title-${clause.id}`}
                    value={clause.title}
                    maxLength={160}
                    onChange={(event) => onChange(index, { title: event.target.value })}
                  />
                </Field>
                <Field id={`clause-body-${clause.id}`} label="Content" error={bodyError}>
                  <Textarea
                    id={`clause-body-${clause.id}`}
                    rows={5}
                    value={clause.body}
                    maxLength={8000}
                    onChange={(event) => onChange(index, { body: event.target.value })}
                  />
                </Field>
                <VariableInsert
                  selectId={`variable-insert-${clause.id}`}
                  variables={variables}
                  onInsert={(token) => onChange(index, { body: `${clause.body}${clause.body ? " " : ""}${token}` })}
                />
              </div>
            ) : (
              <p className="text-sm text-ink-muted">Disabled. This clause will not appear in the contract or PDF.</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
