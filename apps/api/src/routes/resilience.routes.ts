import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { authenticate, requireRoles } from '../middleware/security.js';
import { outboxEngine } from '../services/outbox-worker.js';
import { analyticsCircuitBreaker, clinicalCache } from '../services/resilience-cache.js';

const router = Router();
const ANALYTICS_URL = process.env.ANALYTICS_SERVICE_URL || 'http://localhost:8000';

// 1. Enqueue async clinical event into Outbox & trigger worker
router.post('/events/outbox', authenticate, requireRoles(Role.DOCTOR, Role.LAB_TECH, Role.ADMIN), async (req, res) => {
  const schema = z.object({
    eventId: z.string().min(2),
    idempotencyKey: z.string().min(3),
    eventType: z.enum(['LAB_RESULT_VERIFIED', 'APPOINTMENT_CONFIRMED', 'INVOICE_ISSUED']),
    payload: z.record(z.string(), z.unknown()),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid outbox event payload' });
    return;
  }

  const event = outboxEngine.enqueue(parsed.data);
  const runSummary = await outboxEngine.processNextBatch();

  // Invalidate cached department KPIs when new clinical events arrive
  const invalidatedKeys = clinicalCache.invalidatePrefix('kpi:');

  res.status(202).json({
    event,
    runSummary,
    invalidatedCacheEntries: invalidatedKeys,
    queueStats: outboxEngine.getStats(),
  });
});

// 2. Cached + Circuit-Breaker protected cross-service KPI fetch
router.get('/analytics/cached-kpis', authenticate, async (req, res) => {
  const cacheKey = 'kpi:departments';
  const cached = clinicalCache.get<Record<string, unknown>>(cacheKey);
  if (cached) {
    res.json({ source: 'CACHE', degraded: false, data: cached });
    return;
  }

  const forceDown = req.query.simulateDown === 'true';
  const { data, degraded } = await analyticsCircuitBreaker.execute(
    async () => {
      if (forceDown) throw new Error('Simulated Python analytics outage');
      const response = await fetch(`${ANALYTICS_URL}/api/v1/analytics/department-kpis`, {
        signal: AbortSignal.timeout(2000),
      });
      if (!response.ok) throw new Error(`Upstream status ${response.status}`);
      return (await response.json()) as Record<string, unknown>;
    },
    () => ({
      departments: [],
      notice: 'Analytics service temporarily unavailable; serving safe fallback snapshot.',
    })
  );

  if (!degraded) {
    clinicalCache.set(cacheKey, data, 30_000);
  }

  res.json({
    source: degraded ? 'FALLBACK' : 'UPSTREAM',
    degraded,
    circuitState: analyticsCircuitBreaker.getState(),
    data,
  });
});

export default router;