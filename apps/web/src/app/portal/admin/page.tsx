import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function AdminPage() {
  const user = await requireRole('ADMIN', '/portal/admin');
  return (
    <RoleWorkspace
      user={user}
      title="Hospital System Administration"
      subtitle="Manage departments, staff roles, audit logs, and AI feature flags."
      allowedModules={['Staff & RBAC Directory', 'Audit Logs', 'FHIR Interoperability', 'AI Feature Flags']}
    />
  );
}