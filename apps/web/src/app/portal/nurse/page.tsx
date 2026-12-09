import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function NursePage() {
  const user = await requireRole('NURSE', '/portal/nurse');
  return (
    <RoleWorkspace
      user={user}
      title="Nursing Care Station"
      subtitle="Monitor department vitals, triage notes, and active inpatient/OPD care assignments."
      allowedModules={['Department Vitals', 'Triage Assessments', 'Care Plan Execution']}
    />
  );
}