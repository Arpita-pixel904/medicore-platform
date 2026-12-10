# Assessments 05 & 06: Python Clinical ETL Pipeline & FastAPI Analytics/Retrieval Service

## 1. Idempotent Clinical Data Processing Pipeline (Assessment 05)
Implemented in `apps/analytics-py/app/pipeline.py`:
- **Validation & Quarantine:** Rejects records with missing identifiers, unsupported event types, invalid ISO timestamps, or out-of-range turnaround times (`0..10080` min) into an isolated quarantine log without aborting batch execution.
- **Idempotency:** Upserts records keyed by `record_id` so replayed batches update cleanly without duplicating KPI metrics.

## 2. FastAPI Clinical Analytics & Async AI Retrieval Service (Assessment 06)
Implemented in `apps/analytics-py/app/main.py`:
- `POST /api/v1/pipeline/ingest`: Batch clinical ingestion endpoint returning insert, deduplication, and quarantine counts.
- `GET /api/v1/analytics/department-kpis`: Computes department-level event volume, average turnaround time, and abnormal result rates.
- `POST /api/v1/retrieval/semantic-search`: Ranked clinical SOP retrieval with citation scores and regex-based prompt injection filtering.