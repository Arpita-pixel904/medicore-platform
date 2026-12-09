import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Activity, LogOut } from 'lucide-react';
import { ROLE_HOME_ROUTE, ROLE_LABELS } from '@/lib/auth-guard';
import { SessionUserSchema } from '@/lib/schemas';
import { ClinicalAssistantPanel } from '@/components/ai/ClinicalAssistantPanel';

async function PortalShell({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const raw = cookieStore.get('medicore_session')?.value;
  if (!raw) redirect('/login');

  let user;
  try {
    user = SessionUserSchema.parse(JSON.parse(raw));
  } catch {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <Activity className="h-6 w-6 text-teal-600" />
            <div>
              <span className="font-bold text-slate-900">MediCore</span>
              <span className="ml-2 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                {ROLE_LABELS[user.role]}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-slate-700">
              Signed in as <strong>{user.fullName}</strong> ({user.role})
            </span>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" /> Switch Role
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-3">
        <div className="lg:col-span-2">{children}</div>
        <div className="lg:col-span-1">
          <ClinicalAssistantPanel
            role={user.role}
            contextHint={`Active workspace: ${ROLE_HOME_ROUTE[user.role]}`}
          />
        </div>
      </div>
    </div>
  );
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading workspace...</div>}>
      <PortalShell>{children}</PortalShell>
    </Suspense>
  );
}