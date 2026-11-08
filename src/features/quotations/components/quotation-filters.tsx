import { controlClass } from "@/components/ui/control";
import { Select } from "@/components/ui/select";
import { QUOTATION_STATUSES } from "@/features/quotations/schema";
import { quotationStatusLabel } from "@/features/quotations/status";

type QuotationFiltersProps = {
  q: string;
  status: string;
  sort: string;
  dir: string;
  clientId?: string;
};

export function QuotationFilters({ q, status, sort, dir, clientId }: QuotationFiltersProps) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      {clientId ? <input type="hidden" name="clientId" value={clientId} /> : null}
      <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
        <label htmlFor="q" className="text-sm font-medium">
          Search
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Number, title, or client…"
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
          {QUOTATION_STATUSES.map((value) => (
            <option key={value} value={value}>
              {quotationStatusLabel(value)}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="sort" className="text-sm font-medium">
          Sort
        </label>
        <Select id="sort" name="sort" defaultValue={sort} className="w-auto">
          <option value="updated">Updated</option>
          <option value="number">Number</option>
          <option value="total">Total</option>
          <option value="valid">Valid until</option>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="dir" className="text-sm font-medium">
          Direction
        </label>
        <Select id="dir" name="dir" defaultValue={dir} className="w-auto">
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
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
