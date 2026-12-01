import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import express from 'express';
import { env, ROOT_DIR } from './config/env.js';
import { getDb } from './db/database.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { buildCorsMiddleware, buildHelmetMiddleware } from './middleware/security.js';
import adminRouter from './routes/admin.js';
import aiRouter from './routes/ai.js';
import publicRouter from './routes/public.js';

export function createApp() {
  getDb();
  const app = express();

  if (env.trustProxy) {
    app.set('trust proxy', 1);
  }
  app.disable('x-powered-by');

  app.use(buildHelmetMiddleware());
  app.use(buildCorsMiddleware());
  app.use(compression());
  app.use(express.json({ limit: '128kb' }));

  const publicReadLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 2000,
    keyPrefix: 'api-read',
  });
  app.use('/api', (req, res, next) => {
    if (req.path === '/health') return next();
    return publicReadLimiter(req, res, next);
  });

  // API Routes
  app.use('/api', publicRouter);
  app.use('/api', aiRouter);
  app.use('/api/admin', adminRouter);

  // Safe uploaded asset delivery (only validated files inside server/uploads, never repo root!)
  fs.mkdirSync(env.uploadsDir, { recursive: true });
  app.use(
    '/uploads',
    express.static(env.uploadsDir, {
      fallthrough: true,
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    })
  );

  // Production static SPA delivery from Vite dist/ ONLY (never expose __dirname / .env / server/)
  if (fs.existsSync(env.distDir)) {
    app.use(
      express.static(env.distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`) && !filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=300');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/uploads/')
      ) {
        return res.sendFile(path.join(env.distDir, 'index.html'));
      }
      return next();
    });
  } else {
    // Fallback static public assets if dist/ hasn't been built yet
    app.use(express.static(path.join(ROOT_DIR, 'public'), { index: false }));
  }

  // Safe error handler (never leaks raw stack traces or provider secrets)
  app.use((err, _req, res, _next) => {
    if (err?.message?.includes('CORS policy')) {
      return res.status(403).json({ error: 'Origin rejected by security policy.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds allowed limit.' });
    }
    console.error('Unhandled server error:', err?.message || err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
