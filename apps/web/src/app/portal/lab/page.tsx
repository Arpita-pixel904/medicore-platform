import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function LabPage() {
  const user = await requireRole('LAB_TECH', '/portal/lab');
  return (
    <RoleWorkspace
      user={user}
      title="Diagnostics & Laboratory Workbench"
      subtitle="Process specimen orders, validate reference ranges, and publish verified lab reports."
      allowedModules={['Specimen Worklist', 'Reference Range QC', 'Result Publishing']}
    />
  );
}