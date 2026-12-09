import { requireRole } from '@/lib/require-role';
import { RoleWorkspace } from '@/components/dashboards/RoleWorkspace';

export default async function ReceptionistPage() {
  const user = await requireRole('RECEPTIONIST', '/portal/receptionist');
  return (
    <RoleWorkspace
      user={user}
      title="Front Desk & Scheduling Operations"
      subtitle="Register patients, manage OPD slots, and check in arrivals without exposing clinical notes."
      allowedModules={['Patient Registration', 'Appointment Booking', 'OPD Queue Check-In']}
    />
  );
}