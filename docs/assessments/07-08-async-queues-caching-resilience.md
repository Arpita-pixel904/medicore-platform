# Assessments 07 & 08: Async Clinical Event Queues, Outbox Workers, Cache Invalidation & Resilience

## 1. Transactional Outbox & Idempotent Retry Worker (Assessment 07)
Implemented in `apps/api/src/services/outbox-worker.ts`:
- **Idempotency:** Tracks committed `idempotencyKey` values so retried or duplicate clinical events (`LAB_RESULT_VERIFIED`, `APPOINTMENT_CONFIRMED`, `INVOICE_ISSUED`) execute once.
- **Retry & Dead-Letter Queue (DLQ):** Retries failed deliveries up to `maxAttempts` before isolating poisoned messages in `DEAD_LETTER` state.

## 2. Caching, Invalidation & Circuit Breaker (Assessment 08)
Implemented in `apps/api/src/services/resilience-cache.ts` and `apps/api/src/routes/resilience.routes.ts`:
- **TTL Cache + Write Invalidation:** Caches department KPI responses (`kpi:*`) and explicitly invalidates prefixes when new clinical events are ingested.
- **Cross-Service Circuit Breaker:** Trips to `OPEN` after consecutive upstream Python analytics failures, serving a degraded fallback payload without cascading timeouts.