import { controlClass } from "@/components/ui/control";
import { Select } from "@/components/ui/select";
import { PAYMENT_STATUSES } from "@/features/payments/schema";
import { paymentStatusLabel } from "@/features/payments/status";

type PaymentFiltersProps = {
  q: string;
  status: string;
  sort: string;
  dir: string;
  invoiceId?: string;
  clientId?: string;
};

export function PaymentFilters({ q, status, sort, dir, invoiceId, clientId }: PaymentFiltersProps) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      {invoiceId ? <input type="hidden" name="invoiceId" value={invoiceId} /> : null}
      {clientId ? <input type="hidden" name="clientId" value={clientId} /> : null}
      <div className="grid min-w-0 flex-1 basis-56 gap-1.5">
        <label htmlFor="q" className="text-sm font-medium">
          Search
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Number, invoice, or client…"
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
          {PAYMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {paymentStatusLabel(value)}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="sort" className="text-sm font-medium">
          Sort
        </label>
        <Select id="sort" name="sort" defaultValue={sort} className="w-auto">
          <option value="received">Received</option>
          <option value="number">Number</option>
          <option value="amount">Amount</option>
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
