# Assessment 01: Healthcare Role-Based Frontend & Contextual AI Extension

## 1. Overview & Architecture
The MediCore frontend (`apps/web`) is built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Zod** schema validation. It implements role-specific dashboards across all 7 required hospital roles (`PATIENT`, `RECEPTIONIST`, `DOCTOR`, `NURSE`, `LAB_TECH`, `BILLING_OFFICER`, `ADMIN`) backed by HTTP-only session cookies and record-relationship authorization checks.

### Key Design Decisions
- **Server-Enforced Route Boundaries (`requireRole`):** Every portal route (`/portal/<role>`) verifies the server-side `medicore_session` cookie and redirects unauthorized cross-role navigation to `/unauthorized` (403).
- **Record-Relationship Visibility (`canViewClinicalNotes`):** Access is evaluated at the individual record level, not just the page level. For example, a `DOCTOR` can view clinical notes for assigned patients (`doc-301` -> `pat-101`) or records with active consent, while unassigned patients without consent (`pat-102`) remain masked. `RECEPTIONIST` and `BILLING_OFFICER` roles are blocked from viewing diagnosis narratives.
- **Safe Error Handling (`SafeApiError` & `SafeErrorAlert`):** All API failures map to sanitized user-facing messages paired with a `X-Correlation-ID` reference—preventing stack traces or internal metadata exposure.

## 2. AI-Assisted User Experience Extension
The `ClinicalAssistantPanel` provides a role-scoped contextual copilot alongside each dashboard:
- **Source Citations:** Every assistant response validates against `AiAssistantResponseSchema` and displays verifiable clinical/operational source references (`ENCOUNTER`, `LAB_REPORT`, `PROTOCOL`, `APPOINTMENT`, `INVOICE`).
- **Cancellation & Controls:** Uses `AbortController` to let users cancel in-flight requests cleanly (`Stop` button) and capture quality feedback (`Helpful` / `Not Helpful`).
- **Graceful Degradation:** Controlled via feature flag (`aiEnabled`) and `503` fallback handling; if the AI endpoint is offline, a non-blocking banner appears while all standard clinical search and record workflows remain operational.

## 3. Setup & Verification
```bash
cd apps/web
npm install
npm test      # Runs Jest + React Testing Library suite
npm run dev   # Starts local server at http://localhost:3000