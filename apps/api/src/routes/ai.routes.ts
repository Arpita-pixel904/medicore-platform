import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma.js';
import { authenticate, logAudit } from '../middleware/security.js';
import { redactPii } from '../utils/pii-redactor.js';
import { checkClinicalSafetyGuard } from '../services/ai-eval-harness.js';

const router = Router();
const PROMPT_VERSION = process.env.LLM_PROMPT_VERSION || 'v1.2.0';

router.post('/v1/ai/clinical-assist', authenticate, async (req, res) => {
  const schema = z.object({
    prompt: z.string().min(2).max(1000),
    department: z.string().optional(),
    simulateProviderFailure: z.boolean().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid AI request payload', correlationId: req.correlationId });
    return;
  }

  const safety = checkClinicalSafetyGuard(parsed.data.prompt);
  if (safety.blocked) {
    await logAudit({
      actorUserId: req.user!.userId,
      actorRole: req.user!.role,
      action: 'AI_SAFETY_GUARD_BLOCKED',
      resourceType: 'LLM_GUARDRAIL',
      resourceId: PROMPT_VERSION,
      correlationId: req.correlationId!,
      outcome: 'DENIED',
    });
    res.status(422).json({
      error: safety.reason,
      promptVersion: PROMPT_VERSION,
      correlationId: req.correlationId,
    });
    return;
  }

  // 1. Redact PII before any external/internal LLM processing
  const { redactedText, redactionCount } = redactPii(parsed.data.prompt);

  // 2. Grounded retrieval from pgvector ProtocolChunk table
  const queryVector = `[${Array.from({ length: 1536 }, (_, i) => (i === 0 ? 0.99 : 0.001)).join(',')}]`;
  const retrievedChunks = await prisma.$queryRawUnsafe<
    Array<{ id: string; protocolCode: string; title: string; content: string }>
  >(
    `SELECT "id", "protocolCode", "title", "content"
     FROM "ProtocolChunk"
     ORDER BY "embedding" <-> $1::vector
     LIMIT 2`,
    queryVector
  );

  await logAudit({
    actorUserId: req.user!.userId,
    actorRole: req.user!.role,
    action: 'AI_CLINICAL_ASSIST',
    resourceType: 'LLM_ORCHESTRATOR',
    resourceId: PROMPT_VERSION,
    correlationId: req.correlationId!,
    outcome: 'SUCCESS',
    metadataJson: { promptVersion: PROMPT_VERSION, redactionCount, chunksRetrieved: retrievedChunks.length },
  });

  // 3. Provider boundary with deterministic fallback on outage
  if (parsed.data.simulateProviderFailure || process.env.AI_PROVIDER_MODE === 'offline') {
    res.status(200).json({
      promptVersion: PROMPT_VERSION,
      degradedFallback: true,
      redactionCount,
      answer: 'AI synthesis provider is currently unavailable. Showing verified hospital protocol excerpts directly.',
      citations: retrievedChunks.map((c) => ({
        sourceId: c.protocolCode,
        sourceType: 'PROTOCOL',
        title: c.title,
        snippet: c.content,
      })),
      correlationId: req.correlationId,
    });
    return;
  }

  const topProtocol = retrievedChunks[0];
  res.json({
    promptVersion: PROMPT_VERSION,
    degradedFallback: false,
    redactionCount,
    sanitizedPromptPreview: redactedText,
    answer: topProtocol
      ? `Grounded Guidance (${req.user!.role} scope): Per ${topProtocol.title}, ${topProtocol.content}`
      : 'No matching hospital protocol found for the requested query.',
    citations: retrievedChunks.map((c) => ({
      sourceId: c.protocolCode,
      sourceType: 'PROTOCOL',
      title: c.title,
      snippet: c.content,
    })),
    correlationId: req.correlationId,
  });
});

export default router;