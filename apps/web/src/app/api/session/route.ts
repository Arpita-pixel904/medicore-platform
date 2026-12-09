import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SessionUser, UserRoleSchema } from '@/lib/schemas';

const DEMO_USERS: Record<string, SessionUser> = {
  PATIENT: { id: 'pat-101', fullName: 'Aarav Sharma', role: 'PATIENT', departmentId: null },
  RECEPTIONIST: { id: 'rec-201', fullName: 'Neha Verma', role: 'RECEPTIONIST', departmentId: 'dept-opd' },
  DOCTOR: { id: 'doc-301', fullName: 'Dr. Rohan Kulkarni', role: 'DOCTOR', departmentId: 'dept-cardio' },
  NURSE: { id: 'nur-401', fullName: 'Priya Nair, RN', role: 'NURSE', departmentId: 'dept-cardio' },
  LAB_TECH: { id: 'lab-501', fullName: 'Vikram Joshi', role: 'LAB_TECH', departmentId: 'dept-path' },
  BILLING_OFFICER: { id: 'bil-601', fullName: 'Sneha Patil', role: 'BILLING_OFFICER', departmentId: 'dept-fin' },
  ADMIN: { id: 'adm-701', fullName: 'Ananya Deshmukh', role: 'ADMIN', departmentId: null },
};

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get('medicore_session')?.value;
  if (!raw) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  try {
    return NextResponse.json({ user: JSON.parse(raw) });
  } catch {
    return NextResponse.json({ user: null }, { status: 401 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = UserRoleSchema.safeParse(body?.role);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid role selected' }, { status: 400 });
  }

  const user = DEMO_USERS[parsed.data];
  const cookieStore = await cookies();
  cookieStore.set('medicore_session', JSON.stringify(user), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  });

  return NextResponse.json({ user });
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete('medicore_session');
  return NextResponse.json({ ok: true });
}