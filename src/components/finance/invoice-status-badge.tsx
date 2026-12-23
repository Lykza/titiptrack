import { Badge, type BadgeTone } from '@/components/ui/badge';
import type { InvoiceStatus } from '@/modules/finance/application/invoice-service';

const statusConfig: Record<InvoiceStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: 'Draft', tone: 'warning' },
  ISSUED: { label: 'Belum Dibayar', tone: 'info' },
  PARTIALLY_PAID: { label: 'Dibayar Sebagian', tone: 'warning' },
  PAID: { label: 'Lunas', tone: 'success' },
  VOIDED: { label: 'Dibatalkan', tone: 'neutral' },
};

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  const cfg = statusConfig[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
