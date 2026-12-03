import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createAuthMiddleware, requireRealmRole } from './auth.js';

export function createApp({ authMiddleware = createAuthMiddleware() } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '10kb', strict: true }));
  app.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests; try again later' },
  }));

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/v1/resources', authMiddleware, requireRealmRole('api-reader', 'api-admin'), (req, res) => {
    res.status(200).json({
      message: 'Authorized read access granted via Keycloak OIDC',
      user: req.auth.username,
      roles: req.auth.roles,
      resource: { id: 'demo-resource-001', classification: 'internal' },
    });
  });

  app.get('/api/v1/admin/policies', authMiddleware, requireRealmRole('api-admin'), (req, res) => {
    res.status(200).json({
      message: 'Administrative access granted',
      user: req.auth.username,
      policies: ['minimum-password-length', 'session-timeout', 'role-assignment-review'],
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Keep unexpected errors generic; detailed stack traces belong in local debugging only.
  app.use((error, _req, res, _next) => {
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request body' });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body too large' });
    }
    console.error(`Unhandled API error: ${error?.message || 'unknown error'}`);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
