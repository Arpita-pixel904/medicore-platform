import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SessionUserSchema } from '@/lib/schemas';

export async function POST(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.get('simulateError') === '503') {
    return NextResponse.json({ error: 'AI provider unavailable' }, { status: 503 });
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get('medicore_session')?.value;
  if (!raw) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sessionParsed = SessionUserSchema.safeParse(JSON.parse(raw));
  if (!sessionParsed.success) {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 500) {
    return NextResponse.json({ error: 'Invalid prompt input' }, { status: 400 });
  }

  const user = sessionParsed.data;
  const correlationId = req.headers.get('X-Correlation-ID') ?? crypto.randomUUID();

  const roleResponses: Record<string, { answer: string; citations: Array<Record<string, string>> }> = {
    DOCTOR: {
      answer: `Encounter Summary for assigned patient Aarav Sharma (pat-101): Controlled hypertension on Amlodipine 5mg; latest HbA1c 6.1%. No drug allergy flags.`,
      citations: [
        {
          sourceId: 'ENC-9042',
          sourceType: 'ENCOUNTER',
          title: 'Cardiology Follow-up Note',
          snippet: 'BP 126/80 mmHg, continue current antihypertensive regimen.',
        },
        {
          sourceId: 'LAB-4410',
          sourceType: 'LAB_REPORT',
          title: 'Metabolic & HbA1c Panel',
          snippet: 'HbA1c 6.1% (Reference: < 5.7% normal, < 6.5% target).',
        },
      ],
    },
    NURSE: {
      answer: `Ward Nursing Checklist (Cardiology Dept): Morning vitals and medication administration due for Bed 12A (Aarav Sharma).`,
      citations: [
        {
          sourceId: 'PROT-12',
          sourceType: 'PROTOCOL',
          title: 'Inpatient Vitals & Meds SOP',
          snippet: 'Record BP/SpO2 every 4 hours for telemetry-monitored patients.',
        },
      ],
    },
    RECEPTIONIST: {
      answer: `Scheduling Lookup: 3 open 15-minute OPD slots available today with Dr. Rohan Kulkarni between 2:00 PM and 3:30 PM. (Clinical notes restricted for Receptionist role.)`,
      citations: [
        {
          sourceId: 'APT-771',
          sourceType: 'APPOINTMENT',
          title: 'Cardiology OPD Roster',
          snippet: 'Slots open at 14:00, 14:30, 15:15.',
        },
      ],
    },
    LAB_TECH: {
      answer: `Pending Lab Queue: 2 STAT specimens awaiting verification (CBC #LAB-4418, Lipid Profile #LAB-4419).`,
      citations: [
        {
          sourceId: 'LAB-4418',
          sourceType: 'LAB_REPORT',
          title: 'Hematology Worklist',
          snippet: 'Sample collected 09:15 AM; analyzer QC passed.',
        },
      ],
    },
    BILLING_OFFICER: {
      answer: `Invoice Audit: Claim #INV-3302 is eligible for standard outpatient consultation + diagnostic bundle coding. Diagnosis narrative hidden per minimum-necessary rule.`,
      citations: [
        {
          sourceId: 'INV-3302',
          sourceType: 'INVOICE',
          title: 'OPD Consolidated Statement',
          snippet: 'Consultation + Lab Panel itemized; insurance pre-auth verified.',
        },
      ],
    },
    PATIENT: {
      answer: `Your upcoming Cardiology follow-up is scheduled for Friday at 10:30 AM. Your recent lab report (#LAB-4410) has been reviewed by Dr. Kulkarni.`,
      citations: [
        {
          sourceId: 'APT-802',
          sourceType: 'APPOINTMENT',
          title: 'Confirmed Patient Visit',
          snippet: 'Friday 10:30 AM — OPD Block B, Room 204.',
        },
      ],
    },
    ADMIN: {
      answer: `Hospital Operations Overview: 94% appointment slot utilization today; zero unauthorized access alerts in the last 24 hours.`,
      citations: [
        {
          sourceId: 'PROT-01',
          sourceType: 'PROTOCOL',
          title: 'Hospital Governance & Audit Policy',
          snippet: 'All cross-department record reads require active consent or emergency break-glass.',
        },
      ],
    },
  };

  const payload = roleResponses[user.role] ?? roleResponses.PATIENT;

  return NextResponse.json({
    answer: payload.answer,
    citations: payload.citations,
    degradedFallback: false,
    correlationId,
  });
}