import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('MediCore@2026', 10);

  const cardio = await prisma.department.upsert({
    where: { code: 'CARDIO' },
    update: {},
    create: { code: 'CARDIO', name: 'Cardiology' },
  });

  const neuro = await prisma.department.upsert({
    where: { code: 'NEURO' },
    update: {},
    create: { code: 'NEURO', name: 'Neurology' },
  });

  const doctor = await prisma.user.upsert({
    where: { email: 'doctor@medicore.local' },
    update: {},
    create: {
      email: 'doctor@medicore.local',
      passwordHash,
      fullName: 'Dr. Rohan Kulkarni',
      role: Role.DOCTOR,
      departmentId: cardio.id,
    },
  });

  const nurse = await prisma.user.upsert({
    where: { email: 'nurse@medicore.local' },
    update: {},
    create: {
      email: 'nurse@medicore.local',
      passwordHash,
      fullName: 'Priya Nair, RN',
      role: Role.NURSE,
      departmentId: cardio.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'reception@medicore.local' },
    update: {},
    create: {
      email: 'reception@medicore.local',
      passwordHash,
      fullName: 'Neha Verma',
      role: Role.RECEPTIONIST,
    },
  });

  await prisma.user.upsert({
    where: { email: 'lab@medicore.local' },
    update: {},
    create: {
      email: 'lab@medicore.local',
      passwordHash,
      fullName: 'Vikram Joshi',
      role: Role.LAB_TECH,
    },
  });

  await prisma.user.upsert({
    where: { email: 'billing@medicore.local' },
    update: {},
    create: {
      email: 'billing@medicore.local',
      passwordHash,
      fullName: 'Sneha Patil',
      role: Role.BILLING_OFFICER,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@medicore.local' },
    update: {},
    create: {
      email: 'admin@medicore.local',
      passwordHash,
      fullName: 'Ananya Deshmukh',
      role: Role.ADMIN,
    },
  });

  const patientUser = await prisma.user.upsert({
    where: { email: 'patient@medicore.local' },
    update: {},
    create: {
      email: 'patient@medicore.local',
      passwordHash,
      fullName: 'Aarav Sharma',
      role: Role.PATIENT,
    },
  });

  const patient1 = await prisma.patient.upsert({
    where: { mrn: 'MRN-1001' },
    update: {},
    create: {
      mrn: 'MRN-1001',
      userId: patientUser.id,
      fullName: 'Aarav Sharma',
      dateOfBirth: new Date('1988-05-14'),
      gender: 'MALE',
      phone: '+91-9820011223',
      allergies: 'Penicillin',
    },
  });

  await prisma.patient.upsert({
    where: { mrn: 'MRN-1002' },
    update: {},
    create: {
      mrn: 'MRN-1002',
      fullName: 'Meera Iyer',
      dateOfBirth: new Date('1994-11-02'),
      gender: 'FEMALE',
      phone: '+91-9820044556',
      allergies: 'None',
    },
  });

  await prisma.consent.create({
    data: {
      patientId: patient1.id,
      grantedToUserId: doctor.id,
      scope: 'CLINICAL_AND_AI_READ',
      isActive: true,
    },
  });

  // Seed sample vector embedding (1536-dim normalized placeholder) for pgvector protocol retrieval
  const dummyVector = `[${Array.from({ length: 1536 }, (_, i) => (i === 0 ? 0.99 : 0.001)).join(',')}]`;
  await prisma.$executeRawUnsafe(
    `INSERT INTO "ProtocolChunk" ("id", "protocolCode", "title", "department", "chunkIndex", "content", "embedding")
     VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
     ON CONFLICT ("protocolCode", "chunkIndex") DO NOTHING`,
    'chunk-htn-01',
    'SOP-CARDIO-01',
    'Adult Hypertension Outpatient Management',
    'Cardiology',
    0,
    'Target clinic BP < 130/80 mmHg. First-line monotherapy includes CCB (Amlodipine 5mg) or ACEi/ARB with 4-week renal panel follow-up.',
    dummyVector
  );

  console.log('MediCore database seeded successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });