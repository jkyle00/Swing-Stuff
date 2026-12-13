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

function extractCanonicalLink(html: string): string {
  const m1 = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);
  const m2 = html.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["']/i);
  return m2?.[1] ? decodeHtmlEntities(m2[1]) : '';
}

function extractEventIdFromUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const pathMatch = rawUrl.match(/\/events\/(?:[^/?#]+\/[^/?#]+\/)?(\d{6,30})/);
  if (pathMatch?.[1]) return pathMatch[1];
  const queryMatch = rawUrl.match(/[?&]event_id=(\d{6,30})/);
  return queryMatch?.[1] ?? null;
}

function isGenericFacebookAssetUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return true;
  const lower = rawUrl.toLowerCase();
  return (
    lower.includes('/rsrc.php') ||
    lower.includes('fb_icon') ||
    lower.includes('facebook.com/images/') ||
    lower.includes('/assets/brand/event-cover-coop')
  );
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

interface FacebookRelayEventData {
  name?: string;
  dayTimeSentence?: string;
  startTimestamp?: number;
  venue?: string;
  address?: string;
  description?: string;
  coverMediaId?: string;
  coverDirectUrl?: string;
  lockedFromTarget?: boolean;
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

function extractCoverFromPhotoNode(photo: Record<string, unknown>): {
  coverMediaId?: string;
  coverDirectUrl?: string;
} {
  let coverMediaId: string | undefined;
  let coverDirectUrl: string | undefined;

  if (typeof photo.id === 'string' && /^\d{6,30}$/.test(photo.id)) {
    coverMediaId = photo.id;
  }

  const imageKeys = ['full_image', 'large_image', 'image', 'viewer_image', 'small_image'] as const;
  for (const key of imageKeys) {
    const imgObj = photo[key] as Record<string, unknown> | undefined;
    const uri = typeof imgObj?.uri === 'string' ? imgObj.uri : '';
    if (!uri) continue;
    if (!coverMediaId) {
      coverMediaId = extractFacebookMediaId(uri);
    }
    if (
      !coverDirectUrl &&
      /^https?:\/\//i.test(uri) &&
      !isGenericFacebookAssetUrl(uri) &&
      !uri.includes('lookaside.fbsbx.com/lookaside/crawler')
    ) {
      coverDirectUrl = uri;
    }
  }

  if (typeof photo.url === 'string' && !coverMediaId) {
    coverMediaId = extractFacebookMediaId(photo.url);
  }

  return { coverMediaId, coverDirectUrl };
}

function walkFacebookJson(node: unknown, targetEventId: string | null, out: FacebookRelayEventData): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkFacebookJson(item, targetEventId, out);
    return;
  }

  const obj = node as Record<string, unknown>;
  const nodeUrl =
    (typeof obj.url === 'string' && obj.url) ||
    (typeof obj.event_url === 'string' && obj.event_url) ||
    (typeof obj.permalink === 'string' && obj.permalink) ||
    '';
  const urlEventId = extractEventIdFromUrl(nodeUrl);
  const directId =
    typeof obj.id === 'string' &&
    /^\d{6,30}$/.test(obj.id) &&
    (obj.__typename === 'Event' ||
      typeof obj.day_time_sentence === 'string' ||
      typeof obj.start_timestamp === 'number' ||
      typeof obj.event_place === 'object' ||
      typeof obj.cover_media_renderer === 'object')
      ? obj.id
      : null;
  const nodeEventId = urlEventId || directId;

  // Never cross-contaminate fields or covers from recommended / unrelated events
  if (targetEventId && nodeEventId && nodeEventId !== targetEventId) {
    return;
  }

  const isTargetMatch = Boolean(
    targetEventId && (nodeEventId === targetEventId || nodeUrl.includes(targetEventId))
  );

  // Primary event core block
  if (typeof obj.day_time_sentence === 'string' && obj.day_time_sentence.trim()) {
    const canWrite = isTargetMatch || (!out.lockedFromTarget && !out.dayTimeSentence);
    if (canWrite) {
      out.dayTimeSentence = obj.day_time_sentence;
      if (isTargetMatch) out.lockedFromTarget = true;
    }
    if (typeof obj.name === 'string' && obj.name.trim() && (isTargetMatch || !out.name)) {
      out.name = obj.name.trim();
    }
    if (typeof obj.start_timestamp === 'number' && (isTargetMatch || !out.startTimestamp)) {
      out.startTimestamp = obj.start_timestamp;
    }
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName && (isTargetMatch || !out.venue)) out.venue = placeName;
    }
    const coverRenderer = obj.cover_media_renderer as Record<string, unknown> | undefined;
    const coverPhoto = coverRenderer?.cover_photo as Record<string, unknown> | undefined;
    const photo = coverPhoto?.photo as Record<string, unknown> | undefined;
    if (photo && typeof photo === 'object') {
      const extracted = extractCoverFromPhotoNode(photo);
      if (extracted.coverMediaId && (isTargetMatch || !out.coverMediaId)) {
        out.coverMediaId = extracted.coverMediaId;
      }
      if (extracted.coverDirectUrl && (isTargetMatch || !out.coverDirectUrl)) {
        out.coverDirectUrl = extracted.coverDirectUrl;
      }
    }
  }

  // Target event cover_media_renderer directly on matched event node
  if (isTargetMatch) {
    out.lockedFromTarget = true;
    const coverRenderer = obj.cover_media_renderer as Record<string, unknown> | undefined;
    const coverPhoto = coverRenderer?.cover_photo as Record<string, unknown> | undefined;
    const photo = coverPhoto?.photo as Record<string, unknown> | undefined;
    if (photo && typeof photo === 'object') {
      const extracted = extractCoverFromPhotoNode(photo);
      if (extracted.coverMediaId) out.coverMediaId = extracted.coverMediaId;
      if (extracted.coverDirectUrl) out.coverDirectUrl = extracted.coverDirectUrl;
    }
  }

  // Primary description / address / place detail block (appears on the viewed event)
  const descObj = obj.event_description as Record<string, unknown> | undefined;
  if (
    descObj &&
    typeof descObj === 'object' &&
    typeof descObj.text === 'string' &&
    descObj.text.trim() &&
    (isTargetMatch || !out.description)
  ) {
    out.description = descObj.text.trim();
  }

  if (typeof obj.one_line_address === 'string' && obj.one_line_address.trim() && (isTargetMatch || !out.address)) {
    out.address = obj.one_line_address.trim();
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName && (isTargetMatch || !out.venue)) out.venue = placeName;
    }
  }

  if (isTargetMatch && typeof obj.name === 'string' && obj.name.trim() && !out.name) {
    out.name = obj.name.trim();
  }
  if (isTargetMatch && typeof obj.start_timestamp === 'number' && !out.startTimestamp) {
    out.startTimestamp = obj.start_timestamp;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      walkFacebookJson(val, targetEventId, out);
    }
  }
}

function extractFacebookRelayEvent(
  html: string,
  sourceUrl: string,
  extraUrlCandidates: string[] = []
): FacebookRelayEventData | null {
  let targetEventId = extractEventIdFromUrl(sourceUrl);
  if (!targetEventId) {
    for (const candidate of extraUrlCandidates) {
      targetEventId = extractEventIdFromUrl(candidate);
      if (targetEventId) break;
    }
  }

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
    collected.startTimestamp ||
    collected.coverMediaId ||
    collected.coverDirectUrl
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

async function fetchImageAsDataUri(imageUrl: string, useFacebookCrawlerUa: boolean): Promise<string | null> {
  try {
    const safeImgUrl = await assertSafePublicUrl(imageUrl);
    const upstream = await fetch(safeImgUrl.toString(), {
      headers: useFacebookCrawlerUa
        ? {
            'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
            Accept: 'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8',
          }
        : {
            'User-Agent': 'Mozilla/5.0 (compatible; SwingHavenEventImporter/1.0; +https://swinghavendanceclub.com)',
            Accept: 'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8',
          },
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });

    if (upstream.url) {
      await assertSafePublicUrl(upstream.url);
    }

    const rawContentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!upstream.ok || !rawContentType.startsWith('image/') || rawContentType === 'image/svg+xml') {
      return null;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 3_000_000) {
      return null;
    }

    const mime = rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

async function mergeHtmlMetadata(
  html: string,
  base: ImportedEventData,
  sourceUrl: string,
  isFacebookHost: boolean
): Promise<ImportedEventData> {
  const result: ImportedEventData = {
    ...base,
    coverImage: '',
    detailsRetrieved: false,
    coverStatus: 'unavailable',
  };
  let foundLiveMeta = false;
  let extractedDate = false;
  let extractedVenue = false;

  const ogUrl = extractMetaTag(html, 'og:url');
  const canonicalUrl = extractCanonicalLink(html);
  const targetEventId =
    extractEventIdFromUrl(sourceUrl) ||
    extractEventIdFromUrl(ogUrl) ||
    extractEventIdFromUrl(canonicalUrl);

  const coverCandidateUrls: string[] = [];
  const queueCoverCandidate = (candidate: string | undefined) => {
    if (!candidate) return;
    if (!coverCandidateUrls.includes(candidate)) {
      coverCandidateUrls.push(candidate);
    }
  };

  // 1. Facebook embedded Relay JSON (most accurate source for Facebook Events)
  const fbData = extractFacebookRelayEvent(html, sourceUrl, [ogUrl, canonicalUrl]);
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

    if (fbData.coverDirectUrl) {
      queueCoverCandidate(fbData.coverDirectUrl);
    }
    if (fbData.coverMediaId) {
      queueCoverCandidate(`https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${fbData.coverMediaId}`);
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
    if (!fbData?.coverMediaId && !fbData?.coverDirectUrl) {
      if (typeof img === 'string' && img.startsWith('http')) {
        queueCoverCandidate(img);
      } else if (Array.isArray(img) && typeof img[0] === 'string' && img[0].startsWith('http')) {
        queueCoverCandidate(img[0]);
      } else if (img && typeof img === 'object' && !Array.isArray(img) && typeof img.url === 'string' && img.url.startsWith('http')) {
        queueCoverCandidate(img.url);
      }
    }
  }

  // 3. OpenGraph & Meta Tags Fallback (reject login walls & mismatched event URLs)
  const ogTitle = extractMetaTag(html, 'og:title');
  const htmlTitle = extractTitleTag(html);
  const candidateTitle = ogTitle || htmlTitle;
  const genericWallTitles = ['log in', 'log into facebook', 'facebook', 'just a moment', 'access denied', 'error'];
  const isWallTitle =
    Boolean(candidateTitle) &&
    genericWallTitles.some((g) => candidateTitle.toLowerCase() === g || candidateTitle.toLowerCase().includes('log in'));

  if (
    candidateTitle &&
    !isWallTitle &&
    !fbData?.name &&
    !jsonEvent?.name
  ) {
    result.title = candidateTitle.replace(/\s*\|\s*Facebook$/i, '').replace(/\s*\|\s*Eventbrite$/i, '').trim().slice(0, 200);
    foundLiveMeta = true;
  }

  const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
  const isLoginDesc = Boolean(ogDesc) && ogDesc.toLowerCase().includes('log in to facebook');
  if (ogDesc && !isLoginDesc) {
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

  const isLoginWall = Boolean(!fbData && !jsonEvent && (isWallTitle || isLoginDesc));
  const ogUrlEventId = extractEventIdFromUrl(ogUrl);
  const ogMatchesOtherEvent = Boolean(targetEventId && ogUrlEventId && ogUrlEventId !== targetEventId);

  const ogImage = extractMetaTag(html, 'og:image');
  if (
    !isLoginWall &&
    !ogMatchesOtherEvent &&
    ogImage &&
    ogImage.startsWith('http') &&
    !isGenericFacebookAssetUrl(ogImage)
  ) {
    const mediaId = extractFacebookMediaId(ogImage);
    if (!fbData?.coverDirectUrl && !fbData?.coverMediaId) {
      if (mediaId) {
        queueCoverCandidate(`https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${mediaId}`);
      } else {
        queueCoverCandidate(ogImage);
      }
    }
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

  // Fetch & verify cover image bytes directly so the saved cover persists without /api/event-cover
  let resolvedCoverDataUri: string | null = null;
  for (const candidate of coverCandidateUrls) {
    const hostLooksFacebook =
      isFacebookHost ||
      candidate.includes('fbcdn.net') ||
      candidate.includes('fbsbx.com') ||
      candidate.includes('facebook.com');
    resolvedCoverDataUri = await fetchImageAsDataUri(candidate, hostLooksFacebook);
    if (resolvedCoverDataUri) break;
  }

  if (resolvedCoverDataUri) {
    result.coverImage = resolvedCoverDataUri;
    result.coverStatus = 'retrieved';
    result.coverMessage = 'Cover image retrieved from event link.';
    foundLiveMeta = true;
  } else {
    result.coverImage = '';
    result.coverStatus = 'unavailable';
    result.coverMessage = isLoginWall
      ? 'Facebook returned a login wall and did not expose the event cover image. Upload the cover artwork from your computer or paste a direct image URL below.'
      : 'Could not retrieve the cover image from that link. Upload the artwork from your computer or paste a direct image URL below.';
  }

  result.detailsRetrieved = foundLiveMeta;
  if (foundLiveMeta) {
    result.sourceNote = resolvedCoverDataUri
      ? 'Imported live event details and cover artwork from link.'
      : 'Imported event text details, but the cover image could not be retrieved automatically.';
  } else {
    result.sourceNote =
      'Facebook did not expose public metadata for this link. Review the fields and upload the cover image below.';
  }

  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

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

      const finalUrl = response.url || safeUrl.toString();
      if (response.url) {
        await assertSafePublicUrl(response.url);
      }
      const finalHost = new URL(finalUrl).hostname.toLowerCase();
      const resolvedIsFacebook =
        isFacebookHost ||
        finalHost === 'facebook.com' ||
        finalHost.endsWith('.facebook.com') ||
        finalHost === 'fb.me' ||
        finalHost === 'fb.com';

      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('text/html')) {
        const html = (await response.text()).slice(0, 2_500_000);
        const enriched = await mergeHtmlMetadata(html, fallback, finalUrl, resolvedIsFacebook);
        res.json(enriched);
        return;
      }
    } catch {
      // Remote site blocked scraping or timed out; return honest fallback without spoofing a cover
    }

    res.json({
      ...fallback,
      coverImage: '',
      coverStatus: 'unavailable',
      coverMessage:
        'Could not reach that link to retrieve its cover image. Upload the artwork from your computer or paste a direct image URL below.',
      sourceNote:
        'Could not read live details from that link. Review the fields and upload the cover image below.',
    });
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
