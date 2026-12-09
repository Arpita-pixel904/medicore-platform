import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { canAccessRoute } from './auth-guard';
import { SessionUser, SessionUserSchema, UserRole } from './schemas';

export async function requireRole(expectedRole: UserRole, pathname: string): Promise<SessionUser> {
  const cookieStore = await cookies();
  const raw = cookieStore.get('medicore_session')?.value;
  if (!raw) redirect('/login');

  let user: SessionUser;
  try {
    user = SessionUserSchema.parse(JSON.parse(raw));
  } catch {
    redirect('/login');
  }

  if (!canAccessRoute(user.role, pathname) && user.role !== expectedRole) {
    redirect('/unauthorized');
  }
  return user;
}