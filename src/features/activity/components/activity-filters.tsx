import { controlClass } from "@/components/ui/control";
import { Select } from "@/components/ui/select";
import { activityActionOptions, activityEntityTypeOptions } from "@/features/activity/present";
import type { ActivityActorOption } from "@/features/activity/service";

type ActivityFiltersProps = {
  from: string;
  to: string;
  actorUserId: string;
  action: string;
  entityType: string;
  actors: ActivityActorOption[];
};

export function ActivityFilters({
  from,
  to,
  actorUserId,
  action,
  entityType,
  actors,
}: ActivityFiltersProps) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <div className="grid gap-1.5">
        <label htmlFor="from" className="text-sm font-medium">
          From
        </label>
        <input id="from" name="from" type="date" defaultValue={from} className={controlClass} />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="to" className="text-sm font-medium">
          To
        </label>
        <input id="to" name="to" type="date" defaultValue={to} className={controlClass} />
      </div>
      <div className="grid min-w-40 gap-1.5">
        <label htmlFor="actorUserId" className="text-sm font-medium">
          Actor
        </label>
        <Select id="actorUserId" name="actorUserId" defaultValue={actorUserId} className="w-auto">
          <option value="">Anyone</option>
          {actors.map((actor) => (
            <option key={actor.id} value={actor.id}>
              {actor.name}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid min-w-48 gap-1.5">
        <label htmlFor="action" className="text-sm font-medium">
          Action
        </label>
        <Select id="action" name="action" defaultValue={action} className="w-auto">
          <option value="">All actions</option>
          {activityActionOptions().map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>
      <div className="grid min-w-36 gap-1.5">
        <label htmlFor="entityType" className="text-sm font-medium">
          Record type
        </label>
        <Select id="entityType" name="entityType" defaultValue={entityType} className="w-auto">
          <option value="">All records</option>
          {activityEntityTypeOptions().map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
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
