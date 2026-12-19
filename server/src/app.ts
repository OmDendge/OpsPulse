import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { allowedOrigins, env } from './config/env';
import { AppError } from './utils/AppError';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { api } from './routes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Render/Vercel proxies, so rate limiting sees the real client IP
  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // Same-origin / curl requests have no Origin header.
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(new AppError(403, 'CORS_ORIGIN_NOT_ALLOWED', `Origin ${origin} is not allowed. Add it to CLIENT_ORIGINS on the server.`));
      }
    })
  );
  app.use(express.json({ limit: '100kb' }));
  if (env.NODE_ENV !== 'test') app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use('/api', api);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
