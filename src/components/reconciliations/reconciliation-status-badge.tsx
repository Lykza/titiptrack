import { Badge, type BadgeTone } from '@/components/ui/badge';
import type { ReconciliationStatus } from '@/modules/reconciliations/application/reconciliation-service';

const statusMap: Record<ReconciliationStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'warning' },
  FINAL: { label: 'Final', tone: 'success' },
  REVERSED: { label: 'Dibalikkan', tone: 'danger' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
};

export function ReconciliationStatusBadge({ status }: { status: ReconciliationStatus }) {
  const cfg = statusMap[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
