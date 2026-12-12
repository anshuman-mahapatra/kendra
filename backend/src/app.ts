import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { authRouter, meRouter } from './routes/auth.routes';
import { coreRouter } from './routes/core.routes';
import { modulesRouter } from './routes/modules.routes';
import { workspaceRouter } from './routes/workspace.routes';
import { adminRouter } from './routes/admin.routes';
import { openApiSpec } from './openapi';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (
          origin === env.FRONTEND_URL ||
          origin.endsWith('.vercel.app') ||
          origin === 'http://localhost' ||
          origin === 'https://localhost' ||
          origin === 'capacitor://localhost' ||
          origin.startsWith('http://localhost:')
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'kendra-api',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });

  app.get('/api/docs', (_req, res) => {
    res.type('html').send(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Kendra API Docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>
      window.onload = () => {
        SwaggerUIBundle({ url: '/api/docs.json', dom_id: '#swagger-ui' });
      };
    </script>
  </body>
</html>`);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', coreRouter);
  app.use('/api', modulesRouter);
  app.use('/api', workspaceRouter);

  app.use(errorHandler);
  return app;
}
