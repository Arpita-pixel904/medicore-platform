import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { attachCorrelationId } from './middleware/security.js';
import { telemetryMiddleware } from './services/telemetry.js';
import clinicalRoutes from './routes/clinical.routes.js';
import aiRoutes from './routes/ai.routes.js';
import resilienceRoutes from './routes/resilience.routes.js';
import observabilityRoutes from './routes/observability.routes.js';

export const app = express();

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim());

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(attachCorrelationId);
app.use(telemetryMiddleware);
app.use(morgan('tiny'));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'medicore-api', timestamp: new Date().toISOString() });
});

app.use('/api', clinicalRoutes);
app.use('/api', aiRoutes);
app.use('/api', resilienceRoutes);
app.use('/api', observabilityRoutes);

// Global safe error handler (no stack trace leaks)
app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(`[${req.correlationId}]`, err.message);
  res.status(500).json({
    error: 'Internal server error',
    correlationId: req.correlationId,
  });
});