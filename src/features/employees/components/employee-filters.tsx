import { controlClass } from "@/components/ui/control";
import { Select } from "@/components/ui/select";

type EmployeeFiltersProps = {
  q: string;
  status: string;
};

export function EmployeeFilters({ q, status }: EmployeeFiltersProps) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
        <label htmlFor="q" className="text-sm font-medium">
          Search
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Name, email, or title…"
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
          <option value="ACTIVE">Active</option>
          <option value="ARCHIVED">Archived</option>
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
