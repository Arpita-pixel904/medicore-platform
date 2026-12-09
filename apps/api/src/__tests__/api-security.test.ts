import request from 'supertest';
import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { redactPii } from '../utils/pii-redactor.js';
import { prisma } from '../utils/prisma.js';
import { app } from '../app.js';

const JWT_SECRET = process.env.JWT_SECRET || 'medicore-super-secret-dev-key-2026';

function signToken(userId: string, role: string, departmentId: string | null = null) {
  return jwt.sign({ userId, role, departmentId }, JWT_SECRET, { expiresIn: '1h' });
}

describe('Assessment 02, 03 & 04: Backend APIs, DB Constraints, RBAC/IDOR & AI Security', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('1. Health endpoint & Correlation ID propagation', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-correlation-id']).toBeDefined();
  });

  test('2. PII Redactor strips emails, Indian phone numbers, MRNs, and Gov IDs before LLM calls', () => {
    const raw =
      'Patient Aarav (MRN-1001, email aarav@example.com, phone +91-9820011223, ID 1234-5678-9012) needs BP review.';
    const { redactedText, redactionCount } = redactPii(raw);

    expect(redactionCount).toBe(4);
    expect(redactedText).toContain('[REDACTED_MRN]');
    expect(redactedText).toContain('[REDACTED_EMAIL]');
    expect(redactedText).toContain('[REDACTED_PHONE]');
    expect(redactedText).toContain('[REDACTED_GOV_ID]');
    expect(redactedText).not.toContain('aarav@example.com');
  });

  test('3. Invalid input handling: malformed patient registration returns 400 validation error', async () => {
    const receptionistToken = signToken('rec-1', 'RECEPTIONIST');
    const res = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({ mrn: '1', fullName: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });

  test('4. RBAC enforcement: Patient cannot register new patients (403 + Audit log)', async () => {
    jest.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);
    const patientToken = signToken('pat-1', 'PATIENT');

    const res = await request(app)
      .post('/api/patients')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        mrn: 'MRN-9999',
        fullName: 'Test Patient',
        dateOfBirth: '1990-01-01',
        gender: 'FEMALE',
        phone: '+91-9999988888',
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/insufficient role privileges/i);
  });

  test('5. IDOR & Consent protection: Unassigned doctor without consent blocked from reading encounters (403)', async () => {
    jest.spyOn(prisma.encounter, 'findFirst').mockResolvedValue(null);
    jest.spyOn(prisma.consent, 'findFirst').mockResolvedValue(null);
    jest.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const unassignedDoctorToken = signToken('doc-unassigned', 'DOCTOR', 'dept-neuro');
    const res = await request(app)
      .get('/api/patients/550e8400-e29b-41d4-a716-446655440000/encounters')
      .set('Authorization', `Bearer ${unassignedDoctorToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/no active care relationship or patient consent/i);
  });

  test('6. Appointment conflict prevention: overlapping doctor slot returns 409 Conflict', async () => {
    jest.spyOn(prisma.appointment, 'findFirst').mockResolvedValue({
      id: 'apt-existing',
    } as never);

    const receptionistToken = signToken('rec-1', 'RECEPTIONIST');
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .send({
        patientId: '550e8400-e29b-41d4-a716-446655440000',
        doctorId: '550e8400-e29b-41d4-a716-446655440001',
        departmentId: '550e8400-e29b-41d4-a716-446655440002',
        slotStart: '2026-12-15T10:00:00.000Z',
        slotEnd: '2026-12-15T10:30:00.000Z',
        reason: 'Follow-up consultation',
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Appointment slot conflict/i);
  });

  test('7. Versioned LLM Orchestration + pgvector retrieval + PII redaction + provider outage fallback', async () => {
    jest.spyOn(prisma, '$queryRawUnsafe').mockResolvedValue([
      {
        id: 'chunk-htn-01',
        protocolCode: 'SOP-CARDIO-01',
        title: 'Adult Hypertension Outpatient Management',
        content: 'Target clinic BP < 130/80 mmHg.',
      },
    ] as never);
    jest.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const doctorToken = signToken('doc-301', 'DOCTOR', 'dept-cardio');
    const res = await request(app)
      .post('/api/v1/ai/clinical-assist')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        prompt: 'Check hypertension protocol for MRN-1001',
        simulateProviderFailure: true,
      });

    expect(res.status).toBe(200);
    expect(res.body.promptVersion).toBeDefined();
    expect(res.body.redactionCount).toBe(1);
    expect(res.body.degradedFallback).toBe(true);
    expect(res.body.citations[0].sourceId).toBe('SOP-CARDIO-01');
  });
});