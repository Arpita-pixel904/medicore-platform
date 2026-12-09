'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { ROLE_HOME_ROUTE, ROLE_LABELS } from '@/lib/auth-guard';
import { UserRole, UserRoleSchema } from '@/lib/schemas';

export default function LoginPage() {
  const router = useRouter();
  const [loadingRole, setLoadingRole] = useState<UserRole | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRoleLogin = async (role: UserRole) => {
    setLoadingRole(role);
    setError(null);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error('Login failed');
      router.push(ROLE_HOME_ROUTE[role]);
    } catch {
      setError('Unable to initialize role session. Please try again.');
      setLoadingRole(null);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-teal-600 p-2.5 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">MediCore Hospital Platform</h1>
            <p className="text-sm text-slate-500">Select a verified clinical or operational role to sign in</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {UserRoleSchema.options.map((role) => (
            <button
              key={role}
              type="button"
              disabled={loadingRole !== null}
              onClick={() => handleRoleLogin(role)}
              className="flex flex-col items-start rounded-xl border border-slate-200 p-4 text-left transition hover:border-teal-600 hover:bg-teal-50/40 disabled:opacity-50"
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">{role}</span>
              <span className="mt-1 font-medium text-slate-900">{ROLE_LABELS[role]}</span>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}