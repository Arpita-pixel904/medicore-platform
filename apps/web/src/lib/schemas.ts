import { z } from 'zod';

export const UserRoleSchema = z.enum([
  'PATIENT',
  'RECEPTIONIST',
  'DOCTOR',
  'NURSE',
  'LAB_TECH',
  'BILLING_OFFICER',
  'ADMIN',
]);

export type UserRole = z.infer<typeof UserRoleSchema>;

export const SessionUserSchema = z.object({
  id: z.string(),
  fullName: z.string().min(1),
  role: UserRoleSchema,
  departmentId: z.string().nullable(),
});

export type SessionUser = z.infer<typeof SessionUserSchema>;

export const PatientSearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Enter at least 2 characters to search')
    .max(80, 'Search query is too long')
    .regex(/^[a-zA-Z0-9\s\-_]+$/, 'Only letters, numbers, spaces, and hyphens allowed'),
});

export const CitationSchema = z.object({
  sourceId: z.string(),
  sourceType: z.enum(['ENCOUNTER', 'LAB_REPORT', 'PROTOCOL', 'APPOINTMENT', 'INVOICE']),
  title: z.string(),
  snippet: z.string(),
});

export const AiAssistantResponseSchema = z.object({
  answer: z.string(),
  citations: z.array(CitationSchema),
  degradedFallback: z.boolean().default(false),
  correlationId: z.string(),
});

export type Citation = z.infer<typeof CitationSchema>;
export type AiAssistantResponse = z.infer<typeof AiAssistantResponseSchema>;