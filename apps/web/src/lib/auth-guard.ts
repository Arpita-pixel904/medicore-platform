import { SessionUser, UserRole } from './schemas';

export const ROLE_HOME_ROUTE: Record<UserRole, string> = {
  PATIENT: '/portal/patient',
  RECEPTIONIST: '/portal/receptionist',
  DOCTOR: '/portal/doctor',
  NURSE: '/portal/nurse',
  LAB_TECH: '/portal/lab',
  BILLING_OFFICER: '/portal/billing',
  ADMIN: '/portal/admin',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  PATIENT: 'Patient Portal',
  RECEPTIONIST: 'Front Desk & Reception',
  DOCTOR: 'Clinician & Physician',
  NURSE: 'Nursing Station',
  LAB_TECH: 'Diagnostics & Laboratory',
  BILLING_OFFICER: 'Billing & Revenue',
  ADMIN: 'Hospital Administration',
};

export interface ClinicalRecordMeta {
  patientId: string;
  assignedDoctorId?: string;
  assignedNurseId?: string;
  departmentId?: string;
  hasActiveConsent: boolean;
}

export function canAccessRoute(role: UserRole, pathname: string): boolean {
  if (role === 'ADMIN') return true;
  return pathname.startsWith(ROLE_HOME_ROUTE[role]);
}

export function canViewClinicalNotes(user: SessionUser, record: ClinicalRecordMeta): boolean {
  if (user.role === 'PATIENT') return user.id === record.patientId;
  if (user.role === 'DOCTOR') {
    return record.assignedDoctorId === user.id || record.hasActiveConsent;
  }
  if (user.role === 'NURSE') {
    return (
      record.assignedNurseId === user.id ||
      (Boolean(user.departmentId) && user.departmentId === record.departmentId && record.hasActiveConsent)
    );
  }
  // Receptionist, Billing Officer, Lab Tech, Admin cannot view full diagnosis notes by default
  return false;
}