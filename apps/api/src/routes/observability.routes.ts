import { Router } from 'express';
import { z } from 'zod';
import { Role } from '@prisma/client';
import { authenticate, requireRoles } from '../middleware/security.js';
import { runClinicalEvalSuite } from '../services/ai-eval-harness.js';
import { telemetryCollector } from '../services/telemetry.js';
import { outboxEngine } from '../services/outbox-worker.js';
import { analyticsCircuitBreaker, clinicalCache } from '../services/resilience-cache.js';

const router = Router();

// 1. Run AI Golden Evaluation Harness (Admin / Clinical QA)
router.post('/v1/ai/evaluate', authenticate, requireRoles(Role.ADMIN, Role.DOCTOR), (req, res) => {
  const schema = z.object({
    promptVersion: z.string().default('v1.2.0'),
  });
  const parsed = schema.safeParse(req.body ?? {});
  const version = parsed.success ? parsed.data.promptVersion : 'v1.2.0';

  const report = runClinicalEvalSuite(version);
  res.json(report);
});

// 2. Unified Observability & Health Telemetry Snapshot (Admin only)
router.get('/observability/metrics', authenticate, requireRoles(Role.ADMIN), (_req, res) => {
  res.json({
    service: 'medicore-api',
    timestamp: new Date().toISOString(),
    httpTelemetry: telemetryCollector.snapshot(),
    outboxQueue: outboxEngine.getStats(),
    cacheStats: {
      hits: clinicalCache.hits,
      misses: clinicalCache.misses,
    },
    upstreamCircuitState: analyticsCircuitBreaker.getState(),
  });
});

export default router;