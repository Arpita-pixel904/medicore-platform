import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { Role } from '@prisma/client';
import { prisma } from '../utils/prisma.js';

export interface AuthPayload {
  userId: string;
  role: Role;
  departmentId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
      correlationId?: string;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'medicore-super-secret-dev-key-2026';

export function attachCorrelationId(req: Request, res: Response, next: NextFunction) {
  const id = (req.headers['x-correlation-id'] as string) || crypto.randomUUID();
  req.correlationId = id;
  res.setHeader('X-Correlation-ID', id);
  next();
}

export async function logAudit(params: {
  actorUserId?: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  correlationId: string;
  outcome: 'SUCCESS' | 'DENIED';
  metadataJson?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      actorUserId: params.actorUserId ?? null,
      actorRole: params.actorRole,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId,
      correlationId: params.correlationId,
      outcome: params.outcome,
      metadataJson: (params.metadataJson as object) ?? {},
    },
  });
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required', correlationId: req.correlationId });
    return;
  }

  try {
    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, JWT_SECRET) as AuthPayload;
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token', correlationId: req.correlationId });
  }
}

export function requireRoles(...allowedRoles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      await logAudit({
        actorUserId: req.user?.userId,
        actorRole: req.user?.role ?? 'ANONYMOUS',
        action: `RBAC_BLOCK_${req.method}_${req.path}`,
        resourceType: 'ENDPOINT',
        resourceId: req.path,
        correlationId: req.correlationId ?? 'unknown',
        outcome: 'DENIED',
      }).catch(() => {});

      res.status(403).json({
        error: 'Access denied: insufficient role privileges',
        correlationId: req.correlationId,
      });
      return;
    }
    next();
  };
}

export async function checkPatientAccess(user: AuthPayload, patientId: string): Promise<boolean> {
  if (user.role === 'ADMIN') return true;

  if (user.role === 'PATIENT') {
    const patient = await prisma.patient.findUnique({ where: { id: patientId } });
    return patient?.userId === user.userId;
  }

  if (user.role === 'DOCTOR' || user.role === 'NURSE') {
    // Allowed if assigned to an encounter/appointment OR granted explicit active consent
    const hasAssignment = await prisma.encounter.findFirst({
      where: {
        patientId,
        OR: [{ doctorId: user.userId }, { nurseId: user.userId }],
      },
    });
    if (hasAssignment) return true;

    const consent = await prisma.consent.findFirst({
      where: {
        patientId,
        isActive: true,
        OR: [{ grantedToUserId: user.userId }, { grantedToRole: user.role }],
      },
    });
    return Boolean(consent);
  }

  return false;
}