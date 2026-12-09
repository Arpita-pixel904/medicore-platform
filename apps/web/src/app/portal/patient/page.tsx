import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function PatientPage() {
  const user = await requireRole('PATIENT', '/portal/patient');
  return (
    <RoleWorkspace
      user={user}
      title="Patient Health Dashboard"
      subtitle="View your appointments, lab results, prescriptions, and billing statements."
      allowedModules={['My Appointments', 'My Encounters', 'Lab Reports', 'Invoices & Consent']}
    />
  );
}