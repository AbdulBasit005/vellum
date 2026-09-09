import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AddClauseForm, AddVariableForm } from "@/features/templates/components/template-detail-forms";
import { BUILTIN_VARIABLES } from "@/features/templates/variables";
import { formatDate } from "@/lib/format";

type Variable = {
  id: string;
  key: string;
  label: string;
  source: string;
  defaultValue: string | null;
  required: boolean;
  templateVersionId: string;
};

type Clause = {
  id: string;
  key: string;
  title: string;
  body: string;
  isRequired: boolean;
  templateVersionId: string;
};

type Version = {
  id: string;
  version: number;
  name: string;
  generatedAt: Date;
  isImmutable: boolean;
};

export function Overview({
  template,
}: {
  template: {
    name: string;
    description: string | null;
    category: string | null;
    jurisdiction: string | null;
    currentVersion: number;
    createdAt: Date;
    body: string;
  };
}) {
  return (
    <dl className="grid gap-3 border border-line bg-paper-raised p-4 text-sm md:grid-cols-2">
      <Item label="Name" value={template.name} />
      <Item label="Version" value={`v${template.currentVersion}`} />
      <Item label="Category" value={template.category} />
      <Item label="Jurisdiction" value={template.jurisdiction} />
      <div className="md:col-span-2">
        <dt className="text-ink-muted">Description</dt>
        <dd className="mt-1 whitespace-pre-wrap">{template.description || "—"}</dd>
      </div>
      <Item label="Created" value={formatDate(template.createdAt)} />
    </dl>
  );
}

export function Body({ body }: { body: string }) {
  if (!body.trim()) {
    return (
      <EmptyState
        title="No body yet"
        description="Write the reusable agreement text. Tokens such as {{client.name}} are replaced when a contract is created."
      />
    );
  }

  return (
    <pre className="overflow-x-auto whitespace-pre-wrap border border-line bg-paper-raised p-4 font-sans text-sm">
      {body}
    </pre>
  );
}

export function Variables({
  templateId,
  canEdit,
  variables,
}: {
  templateId: string;
  canEdit: boolean;
  variables: Variable[];
}) {
  return (
    <div className="grid gap-4">
      <section>
        <h3 className="font-serif text-lg">Built-in variables</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Always available. They resolve from the client, organization, and contract at create time.
        </p>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {BUILTIN_VARIABLES.map((variable) => (
            <li key={variable.key} className="border border-line bg-paper-raised px-3 py-2 text-sm">
              <p className="font-medium">{variable.label}</p>
              <p className="font-mono text-ink-muted">{`{{${variable.key}}}`}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="grid gap-3">
        <div>
          <h3 className="font-serif text-lg">Custom variables</h3>
          <p className="mt-1 text-sm text-ink-muted">
            Stored on this version only. Changing them later does not rewrite existing contracts.
          </p>
        </div>
        {variables.length === 0 ? (
          <EmptyState title="No custom variables" description="Add keys for values that are not on the client or contract." />
        ) : (
          <ul className="grid gap-2">
            {variables.map((variable) => (
              <li key={variable.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
                <p className="font-medium">{variable.label}</p>
                <p className="text-ink-muted">
                  {`{{${variable.key}}}`} · {variable.source.toLowerCase()}
                  {variable.required ? " · required" : ""}
                  {variable.defaultValue ? ` · default ${variable.defaultValue}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
        {canEdit ? <AddVariableForm templateId={templateId} /> : null}
      </section>
    </div>
  );
}

export function Clauses({
  templateId,
  canEdit,
  clauses,
}: {
  templateId: string;
  canEdit: boolean;
  clauses: Clause[];
}) {
  return (
    <div className="grid gap-3">
      {clauses.length === 0 ? (
        <EmptyState
          title="No clauses yet"
          description="Required clauses are always included. Optional clauses can be selected when creating a contract."
        />
      ) : (
        <ul className="grid gap-2">
          {clauses.map((clause) => (
            <li key={clause.id} className="border border-line bg-paper-raised p-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{clause.title}</p>
                <Badge tone={clause.isRequired ? "seal" : "neutral"}>
                  {clause.isRequired ? "Required" : "Optional"}
                </Badge>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink-muted">{clause.body}</p>
            </li>
          ))}
        </ul>
      )}
      {canEdit ? <AddClauseForm templateId={templateId} /> : null}
    </div>
  );
}

export function Versions({
  currentVersion,
  versions,
}: {
  currentVersion: number;
  versions: Version[];
}) {
  if (versions.length === 0) {
    return (
      <EmptyState
        title="No versions yet"
        description="Publishing freezes the current version. Create a new version to edit again."
      />
    );
  }

  return (
    <ul className="grid gap-2">
      {versions.map((version) => (
        <li key={version.id} className="border border-line bg-paper-raised px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              Version {version.version}
              {version.version === currentVersion ? (
                <Badge tone="seal" className="ml-2">
                  Current
                </Badge>
              ) : null}
              {version.isImmutable ? (
                <Badge className="ml-2">Immutable</Badge>
              ) : (
                <Badge tone="warning" className="ml-2">
                  Editable draft
                </Badge>
              )}
            </p>
            <p className="text-sm text-ink-muted">{formatDate(version.generatedAt)}</p>
          </div>
          <p className="mt-1 text-sm text-ink-muted">{version.name}</p>
        </li>
      ))}
    </ul>
  );
}

export function Activity({
  items,
}: {
  items: Array<{
    id: string;
    action: string;
    createdAt: Date;
    actor: { name: string } | null;
  }>;
}) {
  if (items.length === 0) {
    return (
      <EmptyState title="No activity yet" description="Creates, edits, publishes, and version changes will appear here." />
    );
  }

  return (
    <ol className="grid gap-2">
      {items.map((item) => (
        <li key={item.id} className="border border-line bg-paper-raised px-3 py-2 text-sm">
          <p className="font-medium">{labelForAction(item.action)}</p>
          <p className="text-ink-muted">
            {item.actor?.name ?? "System"} · {formatDate(item.createdAt)}
          </p>
        </li>
      ))}
    </ol>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="mt-1">{value || "—"}</dd>
    </div>
  );
}

function labelForAction(action: string) {
  switch (action) {
    case "template.created":
      return "Template created";
    case "template.edited":
      return "Draft edited";
    case "template.published":
      return "Template published";
    case "template.version_created":
      return "New version created";
    case "template.archived":
      return "Template archived";
    case "template.variable_added":
      return "Variable added";
    case "template.clause_added":
      return "Clause added";
    default:
      return action;
  }
}
