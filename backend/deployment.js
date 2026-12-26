import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export function configureHost(app) {
  const env = process.env;
  const production = env.NODE_ENV === 'production';
  const url = env.FRONTEND_URL || env.RENDER_EXTERNAL_URL || (production ? '' : 'http://localhost:5173');
  if (!url || new URL(url).origin !== url || (production && !url.startsWith('https://'))) {
    throw new Error('Configure an exact FRONTEND_URL origin. Production requires HTTPS.');
  }
  env.FRONTEND_URL = url;
  if (production) {
    if (!env.MAIL_FROM || !(env.RESEND_API_KEY || env.SMTP_URL)) throw new Error('Configure MAIL_FROM and an email provider.');
    if ((env.JWT_SECRET?.length || 0) < 32) throw new Error('Use at least 32 characters for JWT_SECRET.');
  }
  if (env.TRUST_PROXY_HOPS) {
    if (!/^[1-9]$/.test(env.TRUST_PROXY_HOPS)) throw new Error('Invalid TRUST_PROXY_HOPS');
    app.set('trust proxy', Number(env.TRUST_PROXY_HOPS));
  }
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'DENY');
    next();
  });
  return url;
}

export function serveClient(app) {
  const demo = process.env.NODE_ENV === 'demo';
  if (!demo && process.env.NODE_ENV !== 'production') return;
  const dist = fileURLToPath(new URL(demo ? '../frontend/dist-demo/' : '../frontend/dist/', import.meta.url));
  const index = join(dist, 'index.html');
  if (!existsSync(index)) throw new Error('Missing frontend build. Run npm run build --prefix frontend.');
  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }));
  app.use('/assets', express.static(join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/assets/') || !req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache').sendFile(index);
  });
}

export async function requireTransactions(db) {
  const hello = await db.command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw Error('Production requires a MongoDB replica set or sharded cluster for transactions.');
  }
}
