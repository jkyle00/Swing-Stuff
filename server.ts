import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  deriveFallbackEventFromUrl,
  formatPartsFromDate,
  type ImportedEventData,
} from './src/utils/eventLinkParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedFirebaseConfig: FirebaseClientConfig | null = null;
async function getFirebaseClientConfig(): Promise<FirebaseClientConfig | null> {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const raw = await fs.readFile(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    cachedFirebaseConfig = JSON.parse(raw) as FirebaseClientConfig;
    return cachedFirebaseConfig;
  } catch {
    return null;
  }
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'swinghaven2024@gmail.com',
  'kyle@swinghavendanceclub.com',
]);

async function checkFirestoreAdminDoc(
  projectId: string,
  databaseId: string,
  docId: string,
  idToken: string
): Promise<boolean> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(4000),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function verifyFirebaseAdminBearerToken(authHeader: string | undefined): Promise<boolean> {
  const cfg = await getFirebaseClientConfig();
  if (!cfg?.apiKey) return true;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return false;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return false;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean; email?: string }>;
    };
    const user = data.users?.[0];
    if (!user || user.emailVerified !== true || !user.email) return false;

    const lowerEmail = user.email.trim().toLowerCase();
    if (BOOTSTRAPPED_ADMIN_EMAILS.has(lowerEmail)) return true;

    if (cfg.projectId && cfg.firestoreDatabaseId) {
      const emailKey = lowerEmail.replace(/[^a-z0-9_-]/g, '_');
      if (await checkFirestoreAdminDoc(cfg.projectId, cfg.firestoreDatabaseId, emailKey, idToken)) {
        return true;
      }
      if (user.localId && (await checkFirestoreAdminDoc(cfg.projectId, cfg.firestoreDatabaseId, user.localId, idToken))) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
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

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Local or internal hostnames are not allowed.');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Private IP addresses are not allowed.');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error('Host resolves to a restricted IP address.');
  }
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]);
    }
  }
  return '';
}

function extractTitleTag(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

interface JsonLdNode {
  '@type'?: string | string[];
  '@graph'?: JsonLdNode[];
  name?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  image?: string | string[] | { url?: string };
  location?: {
    name?: string;
    address?:
      | string
      | {
          streetAddress?: string;
          addressLocality?: string;
          addressRegion?: string;
          postalCode?: string;
        };
  };
}

function findJsonLdEvent(node: unknown): JsonLdNode | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJsonLdEvent(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as JsonLdNode;
  const types = Array.isArray(obj['@type']) ? obj['@type'] : obj['@type'] ? [obj['@type']] : [];
  if (types.some((t) => typeof t === 'string' && t.toLowerCase().includes('event'))) {
    return obj;
  }
  if (Array.isArray(obj['@graph'])) {
    return findJsonLdEvent(obj['@graph']);
  }
  return null;
}

function extractJsonLdEvent(html: string): JsonLdNode | null {
  const scriptRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const eventNode = findJsonLdEvent(parsed);
      if (eventNode) return eventNode;
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

function formatTimeFromDate(d: Date): string {
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

interface FacebookRelayEventData {
  name?: string;
  dayTimeSentence?: string;
  startTimestamp?: number;
  venue?: string;
  address?: string;
  description?: string;
  coverMediaId?: string;
}

function normalizeUnicodeSpaces(input: string): string {
  return input.replace(/[\u202f\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseFacebookDayTimeSentence(sentence: string): {
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
  timeRange: string;
} | null {
  const clean = normalizeUnicodeSpaces(sentence);
  const atSplit = clean.split(/\s+at\s+/i);
  const datePart = atSplit[0]?.trim() || '';
  const rawTimePart = atSplit.slice(1).join(' at ').trim();

  // Match "Tuesday, December 15, 2026" or "December 15, 2026" or "Tue, Dec 15, 2026"
  const m = datePart.match(/^(?:([A-Za-z]+),\s*)?([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/);
  if (!m) return null;

  const year = m[4] ? Number(m[4]) : new Date().getFullYear();
  const monthToken = m[2];
  const dayInt = Number(m[3]);
  const parsedDate = new Date(`${monthToken} ${dayInt}, ${year} 12:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return null;

  const parts = formatPartsFromDate(parsedDate);
  const timeRange = rawTimePart
    .replace(/\s+(?:EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC|GMT|[A-Z]{2,5})$/, '')
    .trim();

  return {
    monthAbbr: parts.monthAbbr,
    dayNum: parts.dayNum,
    weekdayAbbr: parts.weekdayAbbr,
    fullDate: parts.fullDate,
    timeRange: timeRange || parts.timeRange,
  };
}

function parseDateFromOgDescription(desc: string): {
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
} | null {
  // Example: "Dance event in Anderson, IN by Swing Haven and Anderson Museum of Art on Friday, December 18 2026"
  const m = desc.match(/\bon\s+(?:[A-Za-z]+,\s+)?([A-Za-z]+)\s+(\d{1,2})(?:,?\s*(\d{4}))/i);
  if (!m) return null;
  const parsedDate = new Date(`${m[1]} ${Number(m[2])}, ${Number(m[3])} 12:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return null;
  const parts = formatPartsFromDate(parsedDate);
  return {
    monthAbbr: parts.monthAbbr,
    dayNum: parts.dayNum,
    weekdayAbbr: parts.weekdayAbbr,
    fullDate: parts.fullDate,
  };
}

function extractFacebookMediaId(urlOrUri: string | undefined): string | undefined {
  if (!urlOrUri) return undefined;
  const match = urlOrUri.match(/[?&]media_id=(\d{6,30})/);
  return match?.[1];
}

function walkFacebookJson(node: unknown, targetEventId: string | null, out: FacebookRelayEventData): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkFacebookJson(item, targetEventId, out);
    return;
  }

  const obj = node as Record<string, unknown>;
  const nodeUrl = typeof obj.url === 'string' ? obj.url : '';
  const matchesTargetId = Boolean(targetEventId && nodeUrl.includes(targetEventId));

  // Primary event core block (has day_time_sentence or matches primary event URL with cover/start)
  if (typeof obj.day_time_sentence === 'string' && obj.day_time_sentence.trim()) {
    out.dayTimeSentence = obj.day_time_sentence;
    if (typeof obj.name === 'string' && obj.name.trim()) {
      out.name = obj.name.trim();
    }
    if (typeof obj.start_timestamp === 'number') {
      out.startTimestamp = obj.start_timestamp;
    }
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName) out.venue = placeName;
    }
    const coverRenderer = obj.cover_media_renderer as Record<string, unknown> | undefined;
    const coverPhoto = coverRenderer?.cover_photo as Record<string, unknown> | undefined;
    const photo = coverPhoto?.photo as Record<string, unknown> | undefined;
    if (photo && typeof photo === 'object') {
      if (typeof photo.id === 'string' && /^\d{6,30}$/.test(photo.id)) {
        out.coverMediaId = photo.id;
      } else {
        const smallImg = photo.small_image as Record<string, unknown> | undefined;
        if (typeof smallImg?.uri === 'string') {
          out.coverMediaId = extractFacebookMediaId(smallImg.uri) || out.coverMediaId;
        }
      }
    }
  }

  // Primary description / address / place detail block (only appears on the viewed event)
  const descObj = obj.event_description as Record<string, unknown> | undefined;
  if (descObj && typeof descObj === 'object' && typeof descObj.text === 'string' && descObj.text.trim()) {
    out.description = descObj.text.trim();
  }

  if (typeof obj.one_line_address === 'string' && obj.one_line_address.trim()) {
    out.address = obj.one_line_address.trim();
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName && !out.venue) out.venue = placeName;
    }
  }

  if (matchesTargetId && typeof obj.name === 'string' && obj.name.trim() && !out.name) {
    out.name = obj.name.trim();
  }
  if (matchesTargetId && typeof obj.start_timestamp === 'number' && !out.startTimestamp) {
    out.startTimestamp = obj.start_timestamp;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      walkFacebookJson(val, targetEventId, out);
    }
  }
}

function extractFacebookRelayEvent(html: string, sourceUrl: string): FacebookRelayEventData | null {
  const idMatch = sourceUrl.match(/\/events\/(?:[^/]+\/[^/]+\/)?(\d{6,30})/);
  const targetEventId = idMatch?.[1] ?? null;

  const scriptRegex = /<script[^>]+type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const collected: FacebookRelayEventData = {};
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      walkFacebookJson(parsed, targetEventId, collected);
    } catch {
      // Ignore non-event JSON blocks
    }
  }

  if (
    collected.name ||
    collected.dayTimeSentence ||
    collected.description ||
    collected.venue ||
    collected.address ||
    collected.startTimestamp
  ) {
    return collected;
  }
  return null;
}

function deriveSubtitleFromDescription(description: string, venue: string): string {
  const firstLine = description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 6 && l.length <= 130);
  if (firstLine) return firstLine;
  if (venue && venue !== 'Swing Haven Venue') {
    return `${venue} — Swing Haven Social Dance`;
  }
  return 'Swing Haven — Lesson & Social Dance';
}

function mergeHtmlMetadata(html: string, base: ImportedEventData, sourceUrl: string): ImportedEventData {
  const result: ImportedEventData = { ...base };
  let foundLiveMeta = false;
  let extractedDate = false;
  let extractedVenue = false;

  // 1. Facebook embedded Relay JSON (most accurate source for Facebook Events)
  const fbData = extractFacebookRelayEvent(html, sourceUrl);
  if (fbData) {
    if (fbData.name) {
      result.title = fbData.name.slice(0, 200);
      foundLiveMeta = true;
    }
    if (fbData.dayTimeSentence) {
      const dt = parseFacebookDayTimeSentence(fbData.dayTimeSentence);
      if (dt) {
        result.monthAbbr = dt.monthAbbr;
        result.dayNum = dt.dayNum;
        result.weekdayAbbr = dt.weekdayAbbr;
        result.fullDate = dt.fullDate;
        result.timeRange = dt.timeRange;
        extractedDate = true;
        foundLiveMeta = true;
      }
    } else if (fbData.startTimestamp) {
      const parts = formatPartsFromDate(new Date(fbData.startTimestamp * 1000));
      result.monthAbbr = parts.monthAbbr;
      result.dayNum = parts.dayNum;
      result.weekdayAbbr = parts.weekdayAbbr;
      result.fullDate = parts.fullDate;
      result.timeRange = parts.timeRange;
      extractedDate = true;
      foundLiveMeta = true;
    }

    if (fbData.venue) {
      result.venue = fbData.venue.slice(0, 160);
      extractedVenue = true;
      foundLiveMeta = true;
    }
    if (fbData.address) {
      result.address = fbData.address.slice(0, 300);
      foundLiveMeta = true;
    } else if (extractedVenue && result.venue.toLowerCase().includes('crystal coop')) {
      result.address = '3400 W 53rd St, Anderson, IN 46011-9455, United States';
    } else if (extractedVenue) {
      result.address = 'Anderson, Indiana';
    }

    if (fbData.description) {
      result.description = fbData.description.slice(0, 1900);
      result.subtitle = deriveSubtitleFromDescription(fbData.description, result.venue).slice(0, 250);
      foundLiveMeta = true;
    } else if (extractedVenue) {
      result.subtitle = `${result.venue} — Swing Haven Event`.slice(0, 250);
    }

    if (fbData.coverMediaId) {
      result.coverImage = `/api/event-cover?mediaId=${fbData.coverMediaId}`;
      foundLiveMeta = true;
    }
  }

  // 2. JSON-LD Event Schema (Eventbrite, Meetup, general event pages)
  const jsonEvent = extractJsonLdEvent(html);
  if (jsonEvent) {
    if (typeof jsonEvent.name === 'string' && jsonEvent.name.trim() && !fbData?.name) {
      result.title = decodeHtmlEntities(jsonEvent.name).slice(0, 200);
      foundLiveMeta = true;
    }
    if (typeof jsonEvent.description === 'string' && jsonEvent.description.trim() && !fbData?.description) {
      result.description = decodeHtmlEntities(jsonEvent.description).slice(0, 1900);
      foundLiveMeta = true;
    }
    if (jsonEvent.startDate && !extractedDate) {
      const start = new Date(jsonEvent.startDate);
      if (!Number.isNaN(start.getTime())) {
        const parts = formatPartsFromDate(start);
        result.monthAbbr = parts.monthAbbr;
        result.dayNum = parts.dayNum;
        result.weekdayAbbr = parts.weekdayAbbr;
        result.fullDate = parts.fullDate;
        result.timeRange = parts.timeRange;
        if (jsonEvent.endDate) {
          const end = new Date(jsonEvent.endDate);
          if (!Number.isNaN(end.getTime())) {
            const endParts = formatPartsFromDate(end);
            result.timeRange = `${parts.timeRange} – ${endParts.timeRange}`;
          }
        }
        extractedDate = true;
        foundLiveMeta = true;
      }
    }
    if (jsonEvent.location?.name && !extractedVenue) {
      result.venue = decodeHtmlEntities(jsonEvent.location.name).slice(0, 160);
      extractedVenue = true;
      foundLiveMeta = true;
    }
    const addr = jsonEvent.location?.address;
    if (!fbData?.address) {
      if (typeof addr === 'string' && addr.trim()) {
        result.address = decodeHtmlEntities(addr).slice(0, 300);
      } else if (addr && typeof addr === 'object') {
        const addrParts = [addr.streetAddress, addr.addressLocality, addr.addressRegion, addr.postalCode]
          .filter(Boolean)
          .join(', ');
        if (addrParts) result.address = decodeHtmlEntities(addrParts).slice(0, 300);
      }
    }
    const img = jsonEvent.image;
    if (!fbData?.coverMediaId) {
      if (typeof img === 'string' && img.startsWith('http')) {
        result.coverImage = img;
      } else if (Array.isArray(img) && typeof img[0] === 'string' && img[0].startsWith('http')) {
        result.coverImage = img[0];
      } else if (img && typeof img === 'object' && !Array.isArray(img) && typeof img.url === 'string' && img.url.startsWith('http')) {
        result.coverImage = img.url;
      }
    }
  }

  // 3. OpenGraph & Meta Tags Fallback
  const ogTitle = extractMetaTag(html, 'og:title');
  const htmlTitle = extractTitleTag(html);
  const candidateTitle = ogTitle || htmlTitle;
  const genericWallTitles = ['log in', 'log into facebook', 'facebook', 'just a moment', 'access denied', 'error'];
  if (
    candidateTitle &&
    !genericWallTitles.some((g) => candidateTitle.toLowerCase().includes(g)) &&
    !fbData?.name &&
    !jsonEvent?.name
  ) {
    result.title = candidateTitle.replace(/\s*\|\s*Facebook$/i, '').replace(/\s*\|\s*Eventbrite$/i, '').trim().slice(0, 200);
    foundLiveMeta = true;
  }

  const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
  if (ogDesc && !ogDesc.toLowerCase().includes('log in to facebook')) {
    if (!fbData?.description && !jsonEvent?.description) {
      result.description = ogDesc.slice(0, 1900);
      foundLiveMeta = true;
    }
    if (!extractedDate) {
      const parsedOgDate = parseDateFromOgDescription(ogDesc);
      if (parsedOgDate) {
        result.monthAbbr = parsedOgDate.monthAbbr;
        result.dayNum = parsedOgDate.dayNum;
        result.weekdayAbbr = parsedOgDate.weekdayAbbr;
        result.fullDate = parsedOgDate.fullDate;
        extractedDate = true;
        foundLiveMeta = true;
      }
    }
  }

  const ogImage = extractMetaTag(html, 'og:image');
  if (ogImage && ogImage.startsWith('http') && !fbData?.coverMediaId && !jsonEvent?.image) {
    const mediaId = extractFacebookMediaId(ogImage);
    result.coverImage = mediaId ? `/api/event-cover?mediaId=${mediaId}` : ogImage;
    foundLiveMeta = true;
  }

  const ogStartTime = extractMetaTag(html, 'event:start_time');
  if (ogStartTime && !extractedDate) {
    const start = new Date(ogStartTime);
    if (!Number.isNaN(start.getTime())) {
      const parts = formatPartsFromDate(start);
      result.monthAbbr = parts.monthAbbr;
      result.dayNum = parts.dayNum;
      result.weekdayAbbr = parts.weekdayAbbr;
      result.fullDate = parts.fullDate;
      result.timeRange = parts.timeRange;
      foundLiveMeta = true;
    }
  }

  if (foundLiveMeta) {
    result.sourceNote = 'Imported live details from link';
  }

  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/event-cover', async (req: Request, res: Response) => {
    const mediaId = typeof req.query.mediaId === 'string' ? req.query.mediaId.trim() : '';
    if (!/^\d{6,30}$/.test(mediaId)) {
      res.status(400).send('Invalid mediaId');
      return;
    }

    try {
      const upstream = await fetch(
        `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${mediaId}`,
        {
          headers: {
            'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
          },
          signal: AbortSignal.timeout(6000),
        }
      );
      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok || !contentType.startsWith('image/')) {
        res.status(404).send('Cover image unavailable');
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).send('Could not load cover image');
    }
  });

  app.post('/api/import-event', async (req: Request, res: Response) => {
    const isAuthorized = await verifyFirebaseAdminBearerToken(req.headers.authorization);
    if (!isAuthorized) {
      res.status(401).json({ error: 'Verified admin sign-in is required.' });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Please provide an event URL.' });
      return;
    }

    const withProtocol = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    let safeUrl: URL;
    try {
      safeUrl = await assertSafePublicUrl(withProtocol);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid event URL.';
      res.status(400).json({ error: msg });
      return;
    }

    const fallback = deriveFallbackEventFromUrl(safeUrl.toString());
    const host = safeUrl.hostname.toLowerCase();
    const isFacebookHost =
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.me' ||
      host === 'fb.com';

    try {
      const response = await fetch(safeUrl.toString(), {
        headers: {
          'User-Agent': isFacebookHost
            ? 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
            : 'Mozilla/5.0 (compatible; SwingHavenEventImporter/1.0; +https://swinghavendanceclub.com)',
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('text/html')) {
        const html = (await response.text()).slice(0, 2_500_000);
        const enriched = mergeHtmlMetadata(html, fallback, safeUrl.toString());
        res.json(enriched);
        return;
      }
    } catch {
      // Remote site blocked scraping or timed out; gracefully return URL-derived event details
    }

    res.json(fallback);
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
