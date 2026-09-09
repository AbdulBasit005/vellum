import { controlClass } from "@/components/ui/control";
import { Select } from "@/components/ui/select";
import { TEMPLATE_STATUSES } from "@/features/templates/schema";
import { templateStatusLabel } from "@/features/templates/status";

type TemplateFiltersProps = {
  q: string;
  status: string;
};

export function TemplateFilters({ q, status }: TemplateFiltersProps) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="tab" value="yours" />
      <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
        <label htmlFor="q" className="text-sm font-medium">
          Search
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Name, category, or jurisdiction…"
          maxLength={120}
          className={controlClass}
        />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="status" className="text-sm font-medium">
          Status
        </label>
        <Select id="status" name="status" defaultValue={status} className="w-auto">
          <option value="all">All</option>
          {TEMPLATE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {templateStatusLabel(value)}
            </option>
          ))}
        </Select>
      </div>
      <button
        type="submit"
        className="h-10 rounded-[var(--radius-md)] bg-seal px-3 text-sm font-medium text-paper-raised hover:bg-seal-hover"
      >
        Apply filters
      </button>
    </form>
  );
}
