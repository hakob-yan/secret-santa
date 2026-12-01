// Builds and wires the Express app: middleware, routes, error handling.
// Kept free of listen()/process concerns so it is easy to test or embed.
import express from 'express';
import { PUBLIC_DIR } from './config.js';
import { errorHandler } from './lib/errorMiddleware.js';
import messageRoutes from './routes/messageRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import emailRoutes from './routes/emailRoutes.js';
import { health } from './controllers/healthController.js';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '20kb' }));

  // CORS: accept requests from any origin.
  app.use((req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  // API
  app.use('/api/messages', messageRoutes);
  app.use('/api/wishlist', wishlistRoutes);
  app.get('/api/health', health);

  // Email previews
  app.use('/email', emailRoutes);

  // Static client + dashboard
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  // Errors (must be last)
  app.use(errorHandler);

  return app;
}
