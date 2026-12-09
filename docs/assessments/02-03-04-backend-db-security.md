# Assessments 02, 03 & 04: Clinical Relational Database, Backend REST APIs & Clinical Data Security

## 1. Clinical Relational Schema & `pgvector` (Assessment 03)
Defined in `apps/api/prisma/schema.prisma` using PostgreSQL 16 + `pgvector`:
- **Core Entities (11):** `Department`, `User`, `Patient`, `Appointment`, `Encounter`, `Diagnosis`, `MedicationOrder`, `LabOrder`, `Invoice`, `Consent`, and `AuditLog`.
- **Integrity & Constraints:** Unique `mrn`, `invoiceNumber`, and composite `@@unique([doctorId, slotStart])` to prevent double-booking at the database layer.
- **Vector Grounding (`ProtocolChunk`):** Stores chunked hospital clinical SOPs with `vector(1536)` embeddings queried via cosine/L2 similarity (`<->`) for grounded AI citations.

## 2. Hospital Backend REST APIs & LLM Orchestration (Assessment 02)
Implemented in `apps/api/src/routes/`:
- **Core Endpoints:** `POST /api/auth/login`, `POST /api/patients`, `POST /api/appointments` (409 conflict detection), `GET /api/patients/:patientId/encounters`, `POST /api/encounters`, `PATCH /api/labs/:labOrderId/verify`, `POST /api/invoices`, `POST /api/consents`, and `GET /api/audit-logs`.
- **Versioned LLM Orchestrator (`POST /api/v1/ai/clinical-assist`):** Enforces `LLM_PROMPT_VERSION`, retrieves grounded chunks from `pgvector`, redacts PII prior to model execution, and degrades gracefully to direct protocol excerpts when the AI provider is unavailable.

## 3. Clinical Data Security & Privacy Controls (Assessment 04)
- **Authentication & Least-Privilege RBAC:** JWT verification (`authenticate`) paired with route-level role allowlists (`requireRoles`).
- **Record-Level Consent & IDOR Prevention:** `checkPatientAccess` verifies explicit `Consent` or active `Encounter` care-team assignment before returning clinical notes; unauthorized attempts return `403` and write `DENIED` entries to `AuditLog`.
- **Prompt/Context PII Redaction:** `redactPii()` strips emails, phone numbers, MRNs, and government IDs before LLM invocation.