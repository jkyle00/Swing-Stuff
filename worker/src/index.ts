import firebaseConfig from '../../firebase-applet-config.json';
import { handleFacebookEventImport } from '../../shared/eventImporter.ts';

interface Env {
  ALLOWED_ORIGINS?: string;
}

const DEFAULT_ALLOWED_ORIGINS = [
  'https://swinghavendanceclub.com',
  'https://www.swinghavendanceclub.com',
];

const MAX_REQUEST_BODY_BYTES = 16 * 1024;

function getAllowedCorsOrigin(originHeader: string | null, env: Env): string | null {
  if (!originHeader) return null;
  const trimmed = originHeader.trim();
  const configured = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowedSet = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);

  if (allowedSet.has(trimmed)) {
    return trimmed;
  }
  // Allow Google AI Studio preview origins when testing before/after deployment
  if (/^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+\.us-east1\.run\.app$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function buildCorsHeaders(allowedOrigin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Cache-Control': 'no-store',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const originHeader = request.headers.get('Origin');
    const allowedOrigin = getAllowedCorsOrigin(originHeader, env);
    const corsHeaders = buildCorsHeaders(allowedOrigin);

    if (request.method === 'OPTIONS') {
      if (!allowedOrigin) {
        return new Response('Origin not allowed', { status: 403, headers: { Vary: 'Origin' } });
      }
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'swing-haven-event-import' }, 200, corsHeaders);
    }

    if (url.pathname !== '/api/import-event' && url.pathname !== '/') {
      return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
    }

    if (originHeader && !allowedOrigin) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, { Vary: 'Origin' });
    }

    const declaredLen = Number(request.headers.get('content-length') || '0');
    if (declaredLen > MAX_REQUEST_BODY_BYTES) {
      return jsonResponse({ error: 'Request payload too large.' }, 413, corsHeaders);
    }

    let rawBody = '';
    try {
      rawBody = await request.text();
    } catch {
      return jsonResponse({ error: 'Could not read request body.' }, 400, corsHeaders);
    }
    if (rawBody.length > MAX_REQUEST_BODY_BYTES) {
      return jsonResponse({ error: 'Request payload too large.' }, 413, corsHeaders);
    }

    let payload: { url?: unknown } | null = null;
    try {
      payload = JSON.parse(rawBody) as { url?: unknown };
    } catch {
      return jsonResponse({ error: 'Invalid JSON request body.' }, 400, corsHeaders);
    }

    const targetUrl = typeof payload?.url === 'string' ? payload.url : '';
    const result = await handleFacebookEventImport(
      targetUrl,
      request.headers.get('Authorization'),
      {
        firebaseConfig,
        maxHtmlBytes: 2_500_000,
        maxImageBytes: 3_000_000,
        timeoutMs: 8000,
      }
    );

    return jsonResponse(result.body, result.status, corsHeaders);
  },
};
