export interface OutboxEvent {
  eventId: string;
  idempotencyKey: string;
  eventType: 'LAB_RESULT_VERIFIED' | 'APPOINTMENT_CONFIRMED' | 'INVOICE_ISSUED';
  payload: Record<string, unknown>;
  status: 'PENDING' | 'PROCESSED' | 'DEAD_LETTER';
  attempts: number;
  maxAttempts: number;
  lastError?: string;
}

export class ClinicalOutboxEngine {
  private queue: OutboxEvent[] = [];
  private processedKeys = new Set<string>();
  public deliveredNotifications: Array<{ eventId: string; eventType: string; summary: string }> = [];

  enqueue(params: {
    eventId: string;
    idempotencyKey: string;
    eventType: OutboxEvent['eventType'];
    payload: Record<string, unknown>;
    maxAttempts?: number;
  }): OutboxEvent {
    const existing = this.queue.find((e) => e.idempotencyKey === params.idempotencyKey);
    if (existing) return existing;

    const event: OutboxEvent = {
      eventId: params.eventId,
      idempotencyKey: params.idempotencyKey,
      eventType: params.eventType,
      payload: params.payload,
      status: 'PENDING',
      attempts: 0,
      maxAttempts: params.maxAttempts ?? 3,
    };
    this.queue.push(event);
    return event;
  }

  async processNextBatch(
    handler?: (event: OutboxEvent) => Promise<void>
  ): Promise<{ processed: number; retried: number; deadLettered: number }> {
    let processed = 0;
    let retried = 0;
    let deadLettered = 0;

    for (const event of this.queue) {
      if (event.status !== 'PENDING') continue;

      // Idempotency guard: skip duplicate execution if key already committed
      if (this.processedKeys.has(event.idempotencyKey)) {
        event.status = 'PROCESSED';
        processed += 1;
        continue;
      }

      event.attempts += 1;
      try {
        if (handler) {
          await handler(event);
        }
        this.processedKeys.add(event.idempotencyKey);
        event.status = 'PROCESSED';
        this.deliveredNotifications.push({
          eventId: event.eventId,
          eventType: event.eventType,
          summary: `Dispatched ${event.eventType} (${event.idempotencyKey})`,
        });
        processed += 1;
      } catch (err) {
        event.lastError = err instanceof Error ? err.message : 'Worker execution failed';
        if (event.attempts >= event.maxAttempts) {
          event.status = 'DEAD_LETTER';
          deadLettered += 1;
        } else {
          retried += 1;
        }
      }
    }

    return { processed, retried, deadLettered };
  }

  getStats() {
    return {
      total: this.queue.length,
      pending: this.queue.filter((e) => e.status === 'PENDING').length,
      processed: this.queue.filter((e) => e.status === 'PROCESSED').length,
      deadLetter: this.queue.filter((e) => e.status === 'DEAD_LETTER').length,
    };
  }

  reset() {
    this.queue = [];
    this.processedKeys.clear();
    this.deliveredNotifications = [];
  }
}

export const outboxEngine = new ClinicalOutboxEngine();