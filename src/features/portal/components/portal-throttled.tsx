import { Alert } from "@/components/ui/alert";
import { PortalStatusPanel } from "@/features/portal/components/portal-status-panel";
import { RATE_LIMIT_MESSAGES } from "@/server/rate-limit/policies";

export function PortalThrottled() {
  return (
    <PortalStatusPanel>
      <Alert tone="warning" title={RATE_LIMIT_MESSAGES.portal} />
    </PortalStatusPanel>
  );
}
