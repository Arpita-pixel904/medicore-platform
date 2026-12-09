import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function BillingPage() {
  const user = await requireRole('BILLING_OFFICER', '/portal/billing');
  return (
    <RoleWorkspace
      user={user}
      title="Billing & Revenue Cycle Management"
      subtitle="Generate itemized invoices, reconcile payments, and verify insurance pre-authorizations."
      allowedModules={['Invoice Generation', 'Payment Reconciliation', 'Insurance Claims']}
    />
  );
}