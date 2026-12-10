# Assessments 13 & 14: End-to-End Frontend–Backend Integration & Capstone Verification

## 1. Live Cross-Service Integration (Assessment 13)
Implemented in `apps/web/src/lib/api-client.ts` and `apps/web/src/components/LiveClinicalAiPanel.tsx`:
- Connects Next.js role workspaces to Express REST APIs (`POST /api/auth/login` and `POST /api/v1/ai/clinical-assist`) via `NEXT_PUBLIC_API_URL`.
- Displays live PII redaction counters, prompt contract versions, correlation IDs, grounded `pgvector` SOP citations, and safety guardrail blocks directly in the clinician workspace.

## 2. Full-Stack Capstone Verification Matrix (Assessment 14)
- **Frontend (`apps/web`):** Role-based clinical workspace with Jest UI verification and live AI integration.
- **Backend (`apps/api`):** 13/13 automated Jest/Supertest tests covering JWT/RBAC, record-level consent/IDOR blocking, double-booking conflict prevention (`409`), PII redaction, transactional outbox/DLQ, TTL cache invalidation, circuit breaker, golden AI evaluation harness, and latency telemetry.
- **Analytics & Retrieval (`apps/analytics-py`):** 4/4 automated `pytest` tests verifying idempotent clinical ETL pipelines, quarantine isolation, department KPIs, and prompt-injection protection.