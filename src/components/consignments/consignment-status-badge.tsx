import { Badge, type BadgeTone } from '@/components/ui/badge';
import type { ConsignmentStatus } from '@/modules/consignments/application/consignment-service';

const statusConfig: Record<ConsignmentStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'warning' },
  CONFIRMED: { label: 'Terkonfirmasi', tone: 'success' },
  REVERSED: { label: 'Dibalikkan', tone: 'danger' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
};

export function ConsignmentStatusBadge({ status }: { status: ConsignmentStatus }) {
  const cfg = statusConfig[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
