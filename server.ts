import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  handleFacebookEventImport,
  type FirebaseRuntimeConfig,
} from './shared/eventImporter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedFirebaseConfig: FirebaseRuntimeConfig | null = null;
async function getFirebaseClientConfig(): Promise<FirebaseRuntimeConfig | null> {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const raw = await fs.readFile(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    cachedFirebaseConfig = JSON.parse(raw) as FirebaseRuntimeConfig;
    return cachedFirebaseConfig;
  } catch {
    return null;
  }
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.')
    );
  }
  return true;
}

async function assertNodePublicDns(url: URL): Promise<void> {
  const host = url.hostname.toLowerCase();
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are not allowed.');
    }
    return;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Host resolves to a restricted IP address.');
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/import-event', async (req: Request, res: Response) => {
    const firebaseConfig = await getFirebaseClientConfig();
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const result = await handleFacebookEventImport(rawUrl, req.headers.authorization, {
      firebaseConfig,
      checkHostSecurity: assertNodePublicDns,
      maxHtmlBytes: 2_500_000,
      maxImageBytes: 3_000_000,
      timeoutMs: 8000,
    });
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Swing Haven server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
