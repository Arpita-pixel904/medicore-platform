import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function DoctorPage() {
  const user = await requireRole('DOCTOR', '/portal/doctor');
  return (
    <RoleWorkspace
      user={user}
      title="Clinician & Physician Workspace"
      subtitle="Manage assigned encounters, diagnoses, medication orders, and consented patient charts."
      allowedModules={['Assigned Encounters', 'Diagnoses (ICD-10)', 'e-Prescriptions', 'Lab Orders']}
    />
  );
}