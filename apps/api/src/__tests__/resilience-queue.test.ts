import request from 'supertest';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, test } from '@jest/globals';
import { outboxEngine } from '../services/outbox-worker.js';
import { analyticsCircuitBreaker, clinicalCache } from '../services/resilience-cache.js';
import { app } from '../app.js';

const JWT_SECRET = process.env.JWT_SECRET || 'medicore-super-secret-dev-key-2026';

function signToken(role = 'ADMIN') {
  return jwt.sign({ userId: 'user-res-1', role, departmentId: null }, JWT_SECRET, { expiresIn: '1h' });
}

describe('Assessment 07 & 08: Async Outbox Queues, Retries, Cache Invalidation & Circuit Breaker', () => {
  beforeEach(() => {
    outboxEngine.reset();
    clinicalCache.clear();
    analyticsCircuitBreaker.reset();
  });

  test('1. Outbox deduplicates events by idempotencyKey and delivers once', async () => {
    const token = signToken('LAB_TECH');
    const payload = {
      eventId: 'evt-101',
      idempotencyKey: 'lab-verify-101',
      eventType: 'LAB_RESULT_VERIFIED',
      payload: { labOrderId: 'lab-101', critical: true },
    };

    const first = await request(app)
      .post('/api/events/outbox')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(first.status).toBe(202);
    expect(first.body.queueStats.processed).toBe(1);

    // Replay with same idempotencyKey must not send duplicate notification
    const replay = await request(app)
      .post('/api/events/outbox')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(replay.status).toBe(202);
    expect(outboxEngine.deliveredNotifications.length).toBe(1);
  });

  test('2. Worker retries transient failures and moves exhausted events to DEAD_LETTER', async () => {
    outboxEngine.enqueue({
      eventId: 'evt-fail',
      idempotencyKey: 'fail-key-1',
      eventType: 'INVOICE_ISSUED',
      payload: { invoiceId: 'inv-9' },
      maxAttempts: 2,
    });

    const failingHandler = async () => {
      throw new Error('SMTP gateway timeout');
    };

    const attempt1 = await outboxEngine.processNextBatch(failingHandler);
    expect(attempt1.retried).toBe(1);
    expect(outboxEngine.getStats().pending).toBe(1);

    const attempt2 = await outboxEngine.processNextBatch(failingHandler);
    expect(attempt2.deadLettered).toBe(1);
    expect(outboxEngine.getStats().deadLetter).toBe(1);
  });

  test('3. Cache invalidation clears stale KPIs on new clinical event & Circuit Breaker opens after threshold', async () => {
    clinicalCache.set('kpi:departments', { departments: [{ department: 'CARDIO' }] }, 60_000);
    expect(clinicalCache.get('kpi:departments')).not.toBeNull();

    const token = signToken('DOCTOR');
    const eventRes = await request(app)
      .post('/api/events/outbox')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventId: 'evt-202',
        idempotencyKey: 'lab-verify-202',
        eventType: 'LAB_RESULT_VERIFIED',
        payload: { labOrderId: 'lab-202' },
      });
    expect(eventRes.body.invalidatedCacheEntries).toBe(1);
    expect(clinicalCache.get('kpi:departments')).toBeNull();

    // Two consecutive upstream failures trip Circuit Breaker to OPEN
    await request(app)
      .get('/api/analytics/cached-kpis?simulateDown=true')
      .set('Authorization', `Bearer ${token}`);
    const secondFail = await request(app)
      .get('/api/analytics/cached-kpis?simulateDown=true')
      .set('Authorization', `Bearer ${token}`);

    expect(secondFail.status).toBe(200);
    expect(secondFail.body.degraded).toBe(true);
    expect(secondFail.body.circuitState).toBe('OPEN');
  });
});