import Link from 'next/link';
import { Lock } from 'lucide-react';

export default function UnauthorizedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <Lock className="mx-auto h-10 w-10 text-red-600" />
        <h1 className="mt-4 text-lg font-bold text-slate-900">Access Denied (403)</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current healthcare role or patient-care assignment does not authorize access to this workspace.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-block rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
        >
          Switch Role / Sign In
        </Link>
      </div>
    </main>
  );
}