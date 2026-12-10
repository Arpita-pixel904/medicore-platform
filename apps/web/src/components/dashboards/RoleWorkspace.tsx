'use client';

import LiveClinicalAiPanel from '../LiveClinicalAiPanel';
import { useState } from 'react';
import { Search, ShieldCheck, Lock } from 'lucide-react';
import { canViewClinicalNotes, ClinicalRecordMeta } from '@/lib/auth-guard';
import { PatientSearchSchema, SessionUser } from '@/lib/schemas';
import { SafeErrorAlert } from '@/components/common/SafeErrorAlert';

interface PatientCase extends ClinicalRecordMeta {
  patientName: string;
  appointmentTime: string;
  department: string;
  clinicalSummary: string;
  labStatus: string;
  invoiceStatus: string;
}

const SAMPLE_CASES: PatientCase[] = [
  {
    patientId: 'pat-101',
    patientName: 'Aarav Sharma',
    assignedDoctorId: 'doc-301',
    assignedNurseId: 'nur-401',
    departmentId: 'dept-cardio',
    hasActiveConsent: true,
    appointmentTime: '10:30 AM — Cardiology OPD',
    department: 'Cardiology',
    clinicalSummary: 'Essential Hypertension (I10) — Amlodipine 5mg OD; HbA1c 6.1%',
    labStatus: 'Completed (HbA1c #LAB-4410)',
    invoiceStatus: 'Paid — INR 1,450 (#INV-3302)',
  },
  {
    patientId: 'pat-102',
    patientName: 'Meera Iyer',
    assignedDoctorId: 'doc-999',
    assignedNurseId: 'nur-888',
    departmentId: 'dept-neuro',
    hasActiveConsent: false,
    appointmentTime: '11:45 AM — Neurology OPD',
    department: 'Neurology',
    clinicalSummary: 'Migraine without aura (G43.0) — Sumatriptan PRN',
    labStatus: 'Pending CBC (#LAB-4418)',
    invoiceStatus: 'Pending Insurance Auth (#INV-3309)',
  },
];

interface RoleWorkspaceProps {
  user: SessionUser;
  title: string;
  subtitle: string;
  allowedModules: string[];
}

export function RoleWorkspace({ user, title, subtitle, allowedModules }: RoleWorkspaceProps) {
  const [searchInput, setSearchInput] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) {
      setValidationError(null);
      setActiveFilter('');
      return;
    }
    const result = PatientSearchSchema.safeParse({ query: searchInput });
    if (!result.success) {
      setValidationError(result.error.issues[0].message);
      return;
    }
    setValidationError(null);
    setActiveFilter(result.data.query.toLowerCase());
  };

  const visibleCases = SAMPLE_CASES.filter((c) => {
    if (user.role === 'PATIENT' && c.patientId !== user.id) return false;
    if (!activeFilter) return true;
    return (
      c.patientName.toLowerCase().includes(activeFilter) ||
      c.department.toLowerCase().includes(activeFilter)
    );
  });

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {allowedModules.map((mod) => (
            <span
              key={mod}
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-teal-600" /> {mod}
            </span>
          ))}
        </div>

        <form onSubmit={handleSearch} className="mt-5 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search patient name or department..."
              aria-label="Search records"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Filter
          </button>
        </form>

        {validationError && (
          <div className="mt-3">
            <SafeErrorAlert message={validationError} />
          </div>
        )}
      </div>

      <div className="space-y-3">
        {visibleCases.map((item) => {
          const canSeeClinical = canViewClinicalNotes(user, item);
          const canSeeBilling = ['PATIENT', 'BILLING_OFFICER', 'ADMIN'].includes(user.role);
          const canSeeLab = ['PATIENT', 'DOCTOR', 'NURSE', 'LAB_TECH'].includes(user.role);

          return (
            <div
              key={item.patientId}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-slate-900">{item.patientName}</h2>
                  <p className="text-xs text-slate-500">{item.appointmentTime}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {item.department}
                </span>
              </div>

              <div className="mt-4 grid gap-3 border-t border-slate-100 pt-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Clinical Diagnosis</p>
                  {canSeeClinical ? (
                    <p className="mt-1 text-slate-800">{item.clinicalSummary}</p>
                  ) : (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700">
                      <Lock className="h-3.5 w-3.5" /> Restricted (No active care relationship/role)
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Laboratory</p>
                  {canSeeLab ? (
                    <p className="mt-1 text-slate-800">{item.labStatus}</p>
                  ) : (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700">
                      <Lock className="h-3.5 w-3.5" /> Hidden for {user.role}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500">Billing & Claims</p>
                  {canSeeBilling ? (
                    <p className="mt-1 text-slate-800">{item.invoiceStatus}</p>
                  ) : (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700">
                      <Lock className="h-3.5 w-3.5" /> Hidden for {user.role}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <LiveClinicalAiPanel />

    </section>
  );
}