import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  authenticate,
  checkPatientAccess,
  logAudit,
  requireRoles,
} from '../middleware/security.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'medicore-super-secret-dev-key-2026';

// 1. Auth Login
router.post('/auth/login', async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credentials format', details: parsed.error.flatten() });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = jwt.sign(
    { userId: user.id, role: user.role, departmentId: user.departmentId },
    JWT_SECRET,
    { expiresIn: '8h' }
  );

  await logAudit({
    actorUserId: user.id,
    actorRole: user.role,
    action: 'USER_LOGIN',
    resourceType: 'USER',
    resourceId: user.id,
    correlationId: req.correlationId!,
    outcome: 'SUCCESS',
  });

  res.json({
    token,
    user: { id: user.id, fullName: user.fullName, role: user.role, departmentId: user.departmentId },
  });
});

// 2. Patient Registration (Receptionist / Admin)
router.post('/patients', authenticate, requireRoles(Role.RECEPTIONIST, Role.ADMIN), async (req, res) => {
  const schema = z.object({
    mrn: z.string().min(3),
    fullName: z.string().min(2),
    dateOfBirth: z.string(),
    gender: z.string(),
    phone: z.string().min(8),
    allergies: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const patient = await prisma.patient.create({
    data: {
      ...parsed.data,
      dateOfBirth: new Date(parsed.data.dateOfBirth),
    },
  });

  await logAudit({
    actorUserId: req.user!.userId,
    actorRole: req.user!.role,
    action: 'REGISTER_PATIENT',
    resourceType: 'PATIENT',
    resourceId: patient.id,
    correlationId: req.correlationId!,
    outcome: 'SUCCESS',
  });

  res.status(201).json(patient);
});

// 3. Appointments with Double-Booking Conflict Prevention
router.post('/appointments', authenticate, requireRoles(Role.RECEPTIONIST, Role.DOCTOR, Role.ADMIN), async (req, res) => {
  const schema = z.object({
    patientId: z.string().uuid(),
    doctorId: z.string().uuid(),
    departmentId: z.string().uuid(),
    slotStart: z.string().datetime(),
    slotEnd: z.string().datetime(),
    reason: z.string().min(2),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid appointment payload', details: parsed.error.flatten() });
    return;
  }

  const start = new Date(parsed.data.slotStart);
  const end = new Date(parsed.data.slotEnd);

  // Check overlapping slot for same doctor
  const conflict = await prisma.appointment.findFirst({
    where: {
      doctorId: parsed.data.doctorId,
      status: { not: 'CANCELLED' },
      AND: [{ slotStart: { lt: end } }, { slotEnd: { gt: start } }],
    },
  });

  if (conflict) {
    res.status(409).json({
      error: 'Appointment slot conflict: doctor already booked for this time window',
      correlationId: req.correlationId,
    });
    return;
  }

  const appointment = await prisma.appointment.create({
    data: {
      patientId: parsed.data.patientId,
      doctorId: parsed.data.doctorId,
      departmentId: parsed.data.departmentId,
      slotStart: start,
      slotEnd: end,
      reason: parsed.data.reason,
    },
  });

  res.status(201).json(appointment);
});

// 4. Read Patient Clinical Encounters (Consent & IDOR Enforced)
router.get('/patients/:patientId/encounters', authenticate, async (req, res) => {
    const patientId = String(req.params.patientId);
    const allowed = await checkPatientAccess(req.user!, patientId);

  if (!allowed) {
    await logAudit({
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'READ_ENCOUNTERS_IDOR_BLOCKED',
      resourceType: 'PATIENT',
      resourceId: patientId,
      correlationId: req.correlationId!,
      outcome: 'DENIED',
    });

    res.status(403).json({
      error: 'Access denied: no active care relationship or patient consent',
      correlationId: req.correlationId,
    });
    return;
  }

  const encounters = await prisma.encounter.findMany({
    where: { patientId },
    include: { diagnoses: true, medicationOrders: true, labOrders: true },
    orderBy: { createdAt: 'desc' },
  });

  await logAudit({
    actorUserId: req.user!.userId,
    actorRole: req.user!.role,
    action: 'READ_ENCOUNTERS',
    resourceType: 'PATIENT',
    resourceId: patientId,
    correlationId: req.correlationId!,
    outcome: 'SUCCESS',
  });

  res.json({ encounters });
});

// 5. Create Encounter + Diagnosis + Medication + Lab Order (Doctor only)
router.post('/encounters', authenticate, requireRoles(Role.DOCTOR), async (req, res) => {
  const schema = z.object({
    patientId: z.string().uuid(),
    departmentId: z.string().uuid(),
    chiefComplaint: z.string().min(2),
    clinicalNotes: z.string().min(2),
    diagnosis: z.object({ icd10Code: z.string(), description: z.string() }).optional(),
    medication: z
      .object({ drugName: z.string(), dosage: z.string(), frequency: z.string(), durationDays: z.number().int().positive() })
      .optional(),
    labTest: z.object({ testCode: z.string(), testName: z.string() }).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid encounter input', details: parsed.error.flatten() });
    return;
  }

  const encounter = await prisma.encounter.create({
    data: {
      patientId: parsed.data.patientId,
      doctorId: req.user!.userId,
      departmentId: parsed.data.departmentId,
      chiefComplaint: parsed.data.chiefComplaint,
      clinicalNotes: parsed.data.clinicalNotes,
      diagnoses: parsed.data.diagnosis ? { create: parsed.data.diagnosis } : undefined,
      medicationOrders: parsed.data.medication
        ? { create: { ...parsed.data.medication, prescriberId: req.user!.userId } }
        : undefined,
      labOrders: parsed.data.labTest
        ? { create: { ...parsed.data.labTest, orderedById: req.user!.userId } }
        : undefined,
    },
    include: { diagnoses: true, medicationOrders: true, labOrders: true },
  });

  res.status(201).json(encounter);
});

// 6. Lab Result Verification (Lab Tech only)
router.patch('/labs/:labOrderId/verify', authenticate, requireRoles(Role.LAB_TECH), async (req, res) => {
  const schema = z.object({
    resultValue: z.string().min(1),
    referenceRange: z.string().min(1),
    isAbnormal: z.boolean().default(false),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid lab result payload' });
    return;
  }

  const updated = await prisma.labOrder.update({
    where: { id: String(req.params.labOrderId) },   
    data: {
      ...parsed.data,
      status: 'VERIFIED',
      verifiedById: req.user!.userId,
      verifiedAt: new Date(),
    },
  });

  res.json(updated);
});

// 7. Billing Invoice Creation (Billing Officer only — minimum necessary data)
router.post('/invoices', authenticate, requireRoles(Role.BILLING_OFFICER, Role.ADMIN), async (req, res) => {
  const schema = z.object({
    invoiceNumber: z.string().min(3),
    patientId: z.string().uuid(),
    encounterId: z.string().uuid(),
    lineItems: z.array(z.object({ code: z.string(), label: z.string(), amountInr: z.number().positive() })),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid invoice payload' });
    return;
  }

  const totalAmount = parsed.data.lineItems.reduce((sum, item) => sum + item.amountInr, 0);

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber: parsed.data.invoiceNumber,
      patientId: parsed.data.patientId,
      encounterId: parsed.data.encounterId,
      lineItemsJson: parsed.data.lineItems,
      totalAmount,
    },
  });

  res.status(201).json(invoice);
});

// 8. Patient Consent Grant/Revoke
router.post('/consents', authenticate, requireRoles(Role.PATIENT, Role.ADMIN), async (req, res) => {
  const schema = z.object({
    patientId: z.string().uuid(),
    grantedToUserId: z.string().uuid().optional(),
    grantedToRole: z.nativeEnum(Role).optional(),
    scope: z.string().default('CLINICAL_AND_AI_READ'),
    isActive: z.boolean().default(true),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid consent payload' });
    return;
  }

  const consent = await prisma.consent.create({ data: parsed.data });
  res.status(201).json(consent);
});

// 9. Audit Logs Viewer (Admin only)
router.get('/audit-logs', authenticate, requireRoles(Role.ADMIN), async (_req, res) => {
  const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
  res.json({ logs });
});

export default router;